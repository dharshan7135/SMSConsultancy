// Utilities for normalizing product rack/shelf/location data and building the 2D/3D Rack Minimap model.

export const STORAGE_LOCATIONS = [
  { id: 'ALL', label: 'All Locations', labelTa: 'அனைத்து இடங்கள்', short: 'All' },
  { id: 'MAIN_STORE', label: 'Main Store Floor', labelTa: 'முதன்மை கடை', short: 'Main Store' },
  { id: 'GODOWN', label: 'Godown / Backroom', labelTa: 'கிடங்கு', short: 'Godown' },
  { id: 'COLD_STORAGE', label: 'Cold Storage', labelTa: 'குளிர்பதன அறை', short: 'Cold Room' },
];

export const DEFAULT_RACK_NAMES = Array.from({ length: 10 }, (_, idx) => `Rack ${idx + 1}`);

export const CATEGORY_RACK_HINTS = {
  'Dairy Products': { rack: 'Rack 1', zoneHint: 'Chilled & Dairy' },
  'Oil and Ghee': { rack: 'Rack 2', zoneHint: 'Oils & Ghee' },
  Spices: { rack: 'Rack 3', zoneHint: 'Masalas & Spices' },
  'Rice and Grains': { rack: 'Rack 4', zoneHint: 'Rice & Staples' },
  'Pulses & Lentils': { rack: 'Rack 5', zoneHint: 'Dals & Pulses' },
  Snacks: { rack: 'Rack 6', zoneHint: 'Biscuits & Snacks' },
  Beverages: { rack: 'Rack 7', zoneHint: 'Coffee, Tea & Drinks' },
  'Personal Care': { rack: 'Rack 8', zoneHint: 'Soaps & Shampoos' },
  'Household Items': { rack: 'Rack 9', zoneHint: 'Pooja & Home' },
  'Cleaning Products': { rack: 'Rack 10', zoneHint: 'Detergents & Care' },
};

/**
 * Normalize rack, shelf (rackNo), and display position from a product record.
 * Handles formats like "Rack number 10", "Rack 10", "Rack 4 (402)", "Aisle B", etc.
 */
export function parseRackInfo(product) {
  const rawRack = String(product?.rack || '').trim();
  const rawRackNo = String(product?.rackNo || '').trim();
  const rawPosition = String(product?.position || '').trim();

  let sourceRack = rawRack;
  let extractedShelf = rawRackNo;

  if (!sourceRack && rawPosition) {
    const parenMatch = rawPosition.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    if (parenMatch) {
      sourceRack = parenMatch[1].trim();
      if (!extractedShelf) extractedShelf = parenMatch[2].trim();
    } else {
      sourceRack = rawPosition;
    }
  }

  if (!sourceRack) {
    return {
      isAssigned: false,
      rackKey: 'UNASSIGNED',
      rackLabel: 'Unassigned',
      rackNumber: null,
      shelfCode: extractedShelf,
      positionText: 'Unassigned',
    };
  }

  // Normalize "Rack number 10", "Rack #10", "rack no 10", "rack-10" -> "Rack 10"
  const numMatch = sourceRack.match(/^rack\s*(?:no\.?|number|#|-)?\s*(\d+)$/i);
  if (numMatch) {
    const num = Number(numMatch[1]);
    const label = `Rack ${num}`;
    return {
      isAssigned: true,
      rackKey: label,
      rackLabel: label,
      rackNumber: num,
      shelfCode: extractedShelf,
      positionText: extractedShelf ? `${label} · Shelf ${extractedShelf}` : rawPosition || label,
    };
  }

  return {
    isAssigned: true,
    rackKey: sourceRack,
    rackLabel: sourceRack,
    rackNumber: null,
    shelfCode: extractedShelf,
    positionText: extractedShelf ? `${sourceRack} · ${extractedShelf}` : rawPosition || sourceRack,
  };
}

export function getSuggestedRackForProduct(product) {
  const catName = product?.category?.name || '';
  return CATEGORY_RACK_HINTS[catName]?.rack || 'Rack 1';
}

export function getProductStockStatus(qty, minStockLevel) {
  const avail = Number(qty || 0);
  const min = Number(minStockLevel || 0);
  if (avail <= 0) return 'OUT';
  if (avail <= min) return 'LOW';
  return 'OK';
}

/**
 * Build structured rack map data combining products and active location batches.
 */
export function buildRackMapModel({
  products = [],
  batches = [],
  locationFilter = 'ALL',
  categoryFilter = '',
  statusFilter = 'ALL',
}) {
  const now = new Date();
  const batchByProduct = new Map();

  for (const b of batches || []) {
    if (b.status && b.status !== 'ACTIVE') continue;
    if (b.expiryDate && new Date(b.expiryDate) <= now) continue;
    const pid = Number(b.productId);
    const loc = b.location || 'MAIN_STORE';
    const avail = Math.max(0, Number(b.availableQty || 0));
    const reserved = Math.max(0, Number(b.reservedQty || 0));

    if (!batchByProduct.has(pid)) {
      batchByProduct.set(pid, {
        byLocation: { MAIN_STORE: 0, GODOWN: 0, COLD_STORAGE: 0 },
        reservedByLocation: { MAIN_STORE: 0, GODOWN: 0, COLD_STORAGE: 0 },
        locations: new Set(),
        batchCount: 0,
      });
    }
    const entry = batchByProduct.get(pid);
    entry.byLocation[loc] = (entry.byLocation[loc] || 0) + avail;
    entry.reservedByLocation[loc] = (entry.reservedByLocation[loc] || 0) + reserved;
    if (avail > 0 || reserved > 0) entry.locations.add(loc);
    entry.batchCount += 1;
  }

  const locationTotals = {
    ALL: { products: 0, units: 0 },
    MAIN_STORE: { products: 0, units: 0 },
    GODOWN: { products: 0, units: 0 },
    COLD_STORAGE: { products: 0, units: 0 },
  };

  const enrichedItems = [];
  for (const p of products || []) {
    if (p.isActive === false) continue;
    const pid = Number(p.id);
    const bInfo = batchByProduct.get(pid);
    const byLocation = bInfo
      ? { ...bInfo.byLocation }
      : { MAIN_STORE: Number(p.availableStock || 0), GODOWN: 0, COLD_STORAGE: 0 };

    const totalAvail = bInfo
      ? byLocation.MAIN_STORE + byLocation.GODOWN + byLocation.COLD_STORAGE
      : Number(p.availableStock || 0);

    // Count across location tabs
    locationTotals.ALL.products += 1;
    locationTotals.ALL.units += totalAvail;
    for (const loc of ['MAIN_STORE', 'GODOWN', 'COLD_STORAGE']) {
      if (byLocation[loc] > 0) {
        locationTotals[loc].products += 1;
        locationTotals[loc].units += byLocation[loc];
      }
    }

    const displayQty = locationFilter === 'ALL' ? totalAvail : byLocation[locationFilter] || 0;
    const displayReserved =
      locationFilter === 'ALL'
        ? Number(p.reservedStock || 0)
        : bInfo?.reservedByLocation?.[locationFilter] || 0;

    // When filtering a specific location (e.g., GODOWN), only show products present in that location
    // unless the user is viewing ALL or MAIN_STORE (where assigned shelf products with 0 stock still belong).
    if (locationFilter !== 'ALL' && locationFilter !== 'MAIN_STORE' && displayQty <= 0 && displayReserved <= 0) {
      continue;
    }

    if (categoryFilter && String(p.categoryId) !== String(categoryFilter)) continue;

    const status = getProductStockStatus(displayQty, p.minStockLevel);
    if (statusFilter !== 'ALL' && status !== statusFilter) continue;

    const rackInfo = parseRackInfo(p);
    const primaryLocation =
      byLocation.COLD_STORAGE > 0 && byLocation.COLD_STORAGE >= byLocation.MAIN_STORE && byLocation.COLD_STORAGE >= byLocation.GODOWN
        ? 'COLD_STORAGE'
        : byLocation.GODOWN > 0 && byLocation.MAIN_STORE <= 0
        ? 'GODOWN'
        : 'MAIN_STORE';

    enrichedItems.push({
      ...p,
      rackInfo,
      byLocation,
      totalAvail,
      displayQty,
      displayReserved,
      stockStatus: status,
      primaryLocation,
      activeLocations: bInfo ? Array.from(bInfo.locations) : totalAvail > 0 ? ['MAIN_STORE'] : [],
      batchCount: bInfo?.batchCount || 0,
    });
  }

  // Group into racks; always seed standard Rack 1..Rack 10 bays so the floor blueprint stays complete
  const rackMap = new Map();
  DEFAULT_RACK_NAMES.forEach((name, index) => {
    const num = index + 1;
    const hintEntry = Object.entries(CATEGORY_RACK_HINTS).find(([, v]) => v.rack === name);
    rackMap.set(name, {
      id: name,
      label: name,
      rackNumber: num,
      aisle: num <= 5 ? 'Aisle A' : 'Aisle B',
      hintLabel: hintEntry ? hintEntry[1].zoneHint : `Bay ${num}`,
      products: [],
    });
  });

  const unassignedProducts = [];

  for (const item of enrichedItems) {
    if (!item.rackInfo.isAssigned) {
      unassignedProducts.push(item);
      continue;
    }
    const key = item.rackInfo.rackKey;
    if (!rackMap.has(key)) {
      rackMap.set(key, {
        id: key,
        label: item.rackInfo.rackLabel,
        rackNumber: item.rackInfo.rackNumber,
        aisle: 'Special Zone',
        hintLabel: 'Custom Rack',
        products: [],
      });
    }
    rackMap.get(key).products.push(item);
  }

  const racks = Array.from(rackMap.values())
    .sort((a, b) => {
      if (a.rackNumber != null && b.rackNumber != null) return a.rackNumber - b.rackNumber;
      if (a.rackNumber != null) return -1;
      if (b.rackNumber != null) return 1;
      return a.label.localeCompare(b.label);
    })
    .map((rack) => {
      const sortedProducts = [...rack.products].sort((a, b) => {
        const sA = a.rackInfo.shelfCode || '';
        const sB = b.rackInfo.shelfCode || '';
        if (sA !== sB) return sA.localeCompare(sB, undefined, { numeric: true });
        return a.name.localeCompare(b.name);
      });

      const totalUnits = Math.round(
        (sortedProducts.reduce((sum, p) => sum + Number(p.displayQty || 0), 0) + Number.EPSILON) * 100
      ) / 100;
      const reservedUnits = Math.round(
        (sortedProducts.reduce((sum, p) => sum + Number(p.displayReserved || 0), 0) + Number.EPSILON) * 100
      ) / 100;
      const lowStockCount = sortedProducts.filter((p) => p.stockStatus === 'LOW').length;
      const outOfStockCount = sortedProducts.filter((p) => p.stockStatus === 'OUT').length;
      const healthyCount = sortedProducts.filter((p) => p.stockStatus === 'OK').length;

      const catNames = Array.from(
        new Set(sortedProducts.map((p) => p.category?.name).filter(Boolean))
      );

      const zoneCounts = { MAIN_STORE: 0, GODOWN: 0, COLD_STORAGE: 0 };
      sortedProducts.forEach((p) => {
        zoneCounts.MAIN_STORE += p.byLocation.MAIN_STORE || 0;
        zoneCounts.GODOWN += p.byLocation.GODOWN || 0;
        zoneCounts.COLD_STORAGE += p.byLocation.COLD_STORAGE || 0;
      });

      return {
        ...rack,
        products: sortedProducts,
        productCount: sortedProducts.length,
        totalUnits,
        reservedUnits,
        lowStockCount,
        outOfStockCount,
        healthyCount,
        categories: catNames,
        zoneCounts,
      };
    });

  const activeRacksCount = racks.filter((r) => r.productCount > 0).length;
  const arrangedCount = racks.reduce((s, r) => s + r.productCount, 0);
  const totalUnitsInRacks = Math.round(
    (racks.reduce((s, r) => s + r.totalUnits, 0) + Number.EPSILON) * 100
  ) / 100;
  const alertProductsCount = enrichedItems.filter((p) => p.stockStatus !== 'OK').length;

  return {
    racks,
    allItems: enrichedItems,
    unassignedProducts,
    locationTotals,
    stats: {
      totalRacks: racks.length,
      activeRacksCount,
      arrangedCount,
      unassignedCount: unassignedProducts.length,
      totalUnitsInRacks,
      alertProductsCount,
    },
  };
}
