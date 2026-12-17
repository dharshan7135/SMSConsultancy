import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  MapPin,
  BoxIso,
  Cube,
  WarningTriangle,
  Box3dCenter,
  ViewGrid,
  EditPencil,
  OpenNewWindow,
  Xmark,
  CheckCircle,
  ArrowRight,
  Plus,
} from 'iconoir-react';
import { api, getErrorMessage, DB_UPDATED_EVENT } from '../../../services/api';
import { useToast } from '../../../contexts/ToastContext';
import { useAuth } from '../../../contexts/AuthContext';
import { useLanguage } from '../../../contexts/LanguageContext';
import { getProductImageUrl } from '../../../utils/productImages';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { MorphingInfinity } from '@/components/loading-ui/morphing-infinity';
import {
  STORAGE_LOCATIONS,
  DEFAULT_RACK_NAMES,
  buildRackMapModel,
  getSuggestedRackForProduct,
} from './rackMapUtils';
import { RackMap2D } from './RackMap2D';
import { RackMap3D } from './RackMap3D';

export function RackMapPage({ initialSearch = '' }) {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const { lang, productName, categoryName, unitCode } = useLanguage();

  const [products, setProducts] = useState([]);
  const [batches, setBatches] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [viewType, setViewType] = useState(() => localStorage.getItem('rack-map-view') || '2d'); // 2d | 3d
  const [locationFilter, setLocationFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [locatedProduct, setLocatedProduct] = useState(null);
  const [selectedRackId, setSelectedRackId] = useState('Rack 10');
  const [inspectorTab, setInspectorTab] = useState('rack'); // rack | unassigned
  const [unassignedSearch, setUnassignedSearch] = useState('');
  const didAutoLocateRef = useRef(false);

  // Position editor modal
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ rack: '', rackNo: '' });
  const [savingPos, setSavingPos] = useState(false);

  const loadData = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [pRes, bRes, cRes] = await Promise.all([
        api.get('/products?limit=1000'),
        api.get('/expiry/batches?status=ACTIVE'),
        api.get('/categories'),
      ]);
      setProducts(pRes.data.data || []);
      setBatches(bRes.data.data || []);
      setCategories(cRes.data.data || []);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const onSync = () => loadData({ silent: true });
    window.addEventListener(DB_UPDATED_EVENT, onSync);
    window.addEventListener('focus', onSync);
    return () => {
      window.removeEventListener(DB_UPDATED_EVENT, onSync);
      window.removeEventListener('focus', onSync);
    };
  }, []);

  const model = useMemo(
    () =>
      buildRackMapModel({
        products,
        batches,
        locationFilter,
        categoryFilter,
        statusFilter,
      }),
    [products, batches, locationFilter, categoryFilter, statusFilter]
  );

  // Auto-locate when navigated with ?locate=<productName>
  useEffect(() => {
    if (didAutoLocateRef.current || !initialSearch || !model.allItems.length) return;
    const q = initialSearch.trim().toLowerCase();
    const match = model.allItems.find(
      (p) => p.name.toLowerCase() === q || p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase() === q
    );
    if (match) {
      didAutoLocateRef.current = true;
      setLocatedProduct(match);
      if (match.rackInfo.isAssigned) {
        setSelectedRackId(match.rackInfo.rackKey);
        setInspectorTab('rack');
      } else {
        setInspectorTab('unassigned');
        setUnassignedSearch(match.name);
      }
    }
  }, [initialSearch, model.allItems]);

  // Pick a sensible initial rack once data loads if Rack 10 has 0 items and another rack is populated
  useEffect(() => {
    if (!model.racks.length) return;
    const current = model.racks.find((r) => r.id === selectedRackId);
    if (!current) {
      const firstPopulated = model.racks.find((r) => r.productCount > 0) || model.racks[0];
      if (firstPopulated) setSelectedRackId(firstPopulated.id);
    }
  }, [model.racks, selectedRackId]);

  const selectedRack = useMemo(
    () => model.racks.find((r) => r.id === selectedRackId) || model.racks[0] || null,
    [model.racks, selectedRackId]
  );

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return model.allItems
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.nameTa || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q) ||
          (p.rackInfo.rackLabel || '').toLowerCase().includes(q) ||
          (p.rackInfo.positionText || '').toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [model.allItems, searchQuery]);

  const matchedRackIds = useMemo(() => {
    const q = searchQuery.trim();
    if (!q || locatedProduct) return null;
    return new Set(searchMatches.filter((p) => p.rackInfo.isAssigned).map((p) => p.rackInfo.rackKey));
  }, [searchMatches, searchQuery, locatedProduct]);

  const filteredUnassigned = useMemo(() => {
    const q = unassignedSearch.trim().toLowerCase();
    if (!q) return model.unassignedProducts;
    return model.unassignedProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.category?.name || '').toLowerCase().includes(q)
    );
  }, [model.unassignedProducts, unassignedSearch]);

  const handleViewSwitch = (mode) => {
    setViewType(mode);
    localStorage.setItem('rack-map-view', mode);
  };

  const locateProductOnMap = (product) => {
    setLocatedProduct(product);
    setSearchQuery(product.name);
    setSearchDropdownOpen(false);
    if (product.rackInfo.isAssigned) {
      setSelectedRackId(product.rackInfo.rackKey);
      setInspectorTab('rack');
      toast.success(`Located "${product.name}" in ${product.rackInfo.positionText}`);
    } else {
      setInspectorTab('unassigned');
      setUnassignedSearch(product.name);
      toast.info(`"${product.name}" is currently unassigned — assign a rack from the right panel.`);
    }
  };

  const clearLocated = () => {
    setLocatedProduct(null);
    setSearchQuery('');
    setSearchDropdownOpen(false);
  };

  const openEditPosition = (product, defaultRack = '') => {
    setEditTarget(product);
    setEditForm({
      rack: product.rackInfo?.isAssigned ? product.rackInfo.rackLabel : defaultRack || getSuggestedRackForProduct(product),
      rackNo: product.rackInfo?.shelfCode || '',
    });
  };

  const handleSavePosition = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setSavingPos(true);
    try {
      const rackTrim = editForm.rack.trim();
      const shelfTrim = editForm.rackNo.trim();
      const position = rackTrim ? (shelfTrim ? `${rackTrim} (${shelfTrim})` : rackTrim) : null;
      await api.put(`/products/${editTarget.id}`, {
        rack: rackTrim,
        rackNo: shelfTrim,
        position,
      });
      toast.success(
        rackTrim ? `Updated ${editTarget.name} → ${position}` : `Cleared rack assignment for ${editTarget.name}`
      );
      setEditTarget(null);
      if (rackTrim) {
        setSelectedRackId(rackTrim);
        setInspectorTab('rack');
      }
      await loadData({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingPos(false);
    }
  };

  const quickAssignToSelectedRack = async (product) => {
    if (!selectedRack) return;
    try {
      await api.put(`/products/${product.id}`, {
        rack: selectedRack.label,
        rackNo: product.rackNo || '',
        position: product.rackNo ? `${selectedRack.label} (${product.rackNo})` : selectedRack.label,
      });
      toast.success(`Placed ${product.name} in ${selectedRack.label}`);
      await loadData({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  if (loading) {
    return <MorphingInfinity className="size-20" containerClassName="min-h-[300px]" />;
  }

  if (error) {
    return (
      <div className="erp-card p-6 text-sm" style={{ color: 'var(--color-danger)' }}>
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="erp-card p-3.5">
          <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--color-ink-muted)' }}>
            <Cube className="h-3.5 w-3.5" /> Active Store Racks
          </div>
          <div className="font-mono-num text-xl font-bold mt-1">
            {model.stats.activeRacksCount}{' '}
            <span className="text-xs font-normal" style={{ color: 'var(--color-ink-muted)' }}>
              / {model.stats.totalRacks} bays
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setInspectorTab(model.stats.unassignedCount > 0 ? 'unassigned' : 'rack')}
          className="erp-card p-3.5 text-left transition-colors hover:border-[var(--color-border-strong)] cursor-pointer"
        >
          <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--color-ink-muted)' }}>
            <MapPin className="h-3.5 w-3.5" /> Products Arranged
          </div>
          <div className="font-mono-num text-xl font-bold mt-1">
            {model.stats.arrangedCount}{' '}
            <span className="text-xs font-normal" style={{ color: 'var(--color-warning)' }}>
              · {model.stats.unassignedCount} unassigned
            </span>
          </div>
        </button>

        <div className="erp-card p-3.5">
          <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--color-ink-muted)' }}>
            <BoxIso className="h-3.5 w-3.5" /> Total Units in Racks
          </div>
          <div className="font-mono-num text-xl font-bold mt-1">{model.stats.totalUnitsInRacks}</div>
        </div>

        <button
          type="button"
          onClick={() => setStatusFilter((s) => (s === 'LOW' ? 'ALL' : 'LOW'))}
          className="erp-card p-3.5 text-left transition-colors hover:border-[var(--color-border-strong)] cursor-pointer"
        >
          <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--color-ink-muted)' }}>
            <WarningTriangle className="h-3.5 w-3.5" style={{ color: 'var(--color-warning)' }} /> Stock Alerts
          </div>
          <div className="font-mono-num text-xl font-bold mt-1" style={{ color: 'var(--color-warning)' }}>
            {model.stats.alertProductsCount}{' '}
            <span className="text-xs font-normal" style={{ color: 'var(--color-ink-muted)' }}>
              low / out
            </span>
          </div>
        </button>
      </div>

      {/* Minimap Locator & Controls Bar */}
      <div className="erp-card p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search-to-Locate Input */}
          <div className="relative flex-1 min-w-[240px]">
            <Search
              className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--color-ink-muted)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchDropdownOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setLocatedProduct(null);
                setSearchDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchMatches.length > 0) {
                  e.preventDefault();
                  locateProductOnMap(searchMatches[0]);
                } else if (e.key === 'Escape') {
                  setSearchDropdownOpen(false);
                }
              }}
              placeholder="Locate product on minimap by name, SKU, barcode, or rack..."
              className="w-full rounded-lg border pl-9 pr-8 py-2 text-sm"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
            {(searchQuery || locatedProduct) && (
              <button
                type="button"
                onClick={clearLocated}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-[var(--color-surface-hover)] cursor-pointer"
                aria-label="Clear locator"
              >
                <Xmark className="h-3.5 w-3.5" style={{ color: 'var(--color-ink-muted)' }} />
              </button>
            )}

            {/* Instant Search Autocomplete Results */}
            {searchDropdownOpen && searchQuery.trim() && !locatedProduct && (
              <div
                className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl border shadow-lg max-h-72 overflow-y-auto divide-y"
                style={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-border-strong)',
                }}
              >
                {searchMatches.length === 0 ? (
                  <div className="p-3 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                    No matching products found in current zone filter.
                  </div>
                ) : (
                  searchMatches.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => locateProductOnMap(item)}
                      className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-[var(--color-surface-subtle)] cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={getProductImageUrl(item)}
                          alt={productName(item)}
                          className="w-8 h-8 rounded object-cover border shrink-0"
                          style={{ borderColor: 'var(--color-border)' }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{productName(item)}</div>
                          <div className="font-mono-num text-[11px] truncate" style={{ color: 'var(--color-ink-muted)' }}>
                            {item.sku} · {item.rackInfo.positionText}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge tone={item.stockStatus === 'OK' ? 'success' : item.stockStatus === 'LOW' ? 'warning' : 'danger'}>
                          {item.displayQty} {unitCode(item.unit)}
                        </Badge>
                        <ArrowRight className="h-3.5 w-3.5" style={{ color: 'var(--color-accent-text)' }} />
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Category Filter */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border px-3 py-2 text-xs font-medium"
            style={{ borderColor: 'var(--color-border-strong)' }}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryName(c)}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border px-3 py-2 text-xs font-medium"
            style={{ borderColor: 'var(--color-border-strong)' }}
          >
            <option value="ALL">All Stock Status</option>
            <option value="OK">In Stock</option>
            <option value="LOW">Low Stock</option>
            <option value="OUT">Out of Stock</option>
          </select>

          {/* 2D / 3D Switcher */}
          <div
            className="inline-flex rounded-xl border p-1 gap-1 ml-auto"
            style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
            role="group"
            aria-label="Rack map view mode"
          >
            <button
              type="button"
              onClick={() => handleViewSwitch('2d')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all"
              style={{
                backgroundColor: viewType === '2d' ? 'var(--color-active-bg)' : 'transparent',
                color: viewType === '2d' ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
              }}
            >
              <ViewGrid className="h-3.5 w-3.5" /> 2D Minimap
            </button>
            <button
              type="button"
              onClick={() => handleViewSwitch('3d')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all"
              style={{
                backgroundColor: viewType === '3d' ? 'var(--color-active-bg)' : 'transparent',
                color: viewType === '3d' ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
              }}
            >
              <Box3dCenter className="h-3.5 w-3.5" /> 3D View
            </button>
          </div>
        </div>

        {/* Zone / Location Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--color-border)' }}>
          <div className="flex flex-wrap items-center gap-1.5">
            {STORAGE_LOCATIONS.map((loc) => {
              const active = locationFilter === loc.id;
              const totals = model.locationTotals[loc.id] || { products: 0, units: 0 };
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => setLocationFilter(loc.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? 'var(--color-active-bg)' : 'var(--color-surface-subtle)',
                    color: active ? 'var(--color-active-fg)' : 'var(--color-ink)',
                    borderColor: active ? 'var(--color-active-bg)' : 'var(--color-border)',
                  }}
                >
                  <span>{lang === 'ta' ? loc.labelTa : loc.label}</span>
                  <span className="font-mono-num text-[10px] opacity-80">
                    ({totals.units}u)
                  </span>
                </button>
              );
            })}
          </div>

          {locatedProduct && (
            <div
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border"
              style={{
                backgroundColor: 'var(--color-accent-soft)',
                borderColor: 'var(--color-accent)',
                color: 'var(--color-ink)',
              }}
            >
              <MapPin className="h-3.5 w-3.5" style={{ color: 'var(--color-accent-text)' }} />
              <span>
                Located: <strong>{productName(locatedProduct)}</strong> → {locatedProduct.rackInfo.positionText}
              </span>
              <button type="button" onClick={clearLocated} className="cursor-pointer hover:opacity-75" aria-label="Clear located product">
                <Xmark className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Split Workspace: Map (Left) + Rack Inspector & Unassigned Tray (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-8">
          {viewType === '2d' ? (
            <RackMap2D
              racks={model.racks}
              selectedRackId={selectedRack?.id}
              locatedProduct={locatedProduct}
              matchedRackIds={matchedRackIds}
              locationTotals={model.locationTotals}
              onSelectRack={(id) => {
                setSelectedRackId(id);
                setInspectorTab('rack');
              }}
              onSelectProduct={(p) => setLocatedProduct(p)}
            />
          ) : (
            <RackMap3D
              racks={model.racks}
              selectedRackId={selectedRack?.id}
              locatedProduct={locatedProduct}
              matchedRackIds={matchedRackIds}
              locationTotals={model.locationTotals}
              onSelectRack={(id) => {
                setSelectedRackId(id);
                setInspectorTab('rack');
              }}
            />
          )}
        </div>

        {/* Right Side Inspector Panel */}
        <aside className="xl:col-span-4 erp-card overflow-hidden">
          {/* Inspector Switcher */}
          <div
            className="grid grid-cols-2 border-b text-xs font-semibold"
            style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
          >
            <button
              type="button"
              onClick={() => setInspectorTab('rack')}
              className="py-2.5 px-3 text-center cursor-pointer transition-colors border-b-2"
              style={{
                borderColor: inspectorTab === 'rack' ? 'var(--color-accent)' : 'transparent',
                backgroundColor: inspectorTab === 'rack' ? 'var(--color-surface)' : 'transparent',
                color: inspectorTab === 'rack' ? 'var(--color-ink)' : 'var(--color-ink-muted)',
              }}
            >
              {selectedRack ? selectedRack.label : 'Rack Details'} ({selectedRack?.productCount ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('unassigned')}
              className="py-2.5 px-3 text-center cursor-pointer transition-colors border-b-2"
              style={{
                borderColor: inspectorTab === 'unassigned' ? 'var(--color-accent)' : 'transparent',
                backgroundColor: inspectorTab === 'unassigned' ? 'var(--color-surface)' : 'transparent',
                color: inspectorTab === 'unassigned' ? 'var(--color-ink)' : 'var(--color-ink-muted)',
              }}
            >
              Unassigned ({model.unassignedProducts.length})
            </button>
          </div>

          {inspectorTab === 'rack' && selectedRack ? (
            <div className="p-4 space-y-3.5">
              {/* Selected Rack Header */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-lg font-bold">{selectedRack.label}</h3>
                    <Badge tone="accent">{selectedRack.aisle}</Badge>
                  </div>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--color-ink-muted)' }}>
                    {selectedRack.categories.length > 0
                      ? selectedRack.categories.join(' · ')
                      : selectedRack.hintLabel}
                  </p>
                </div>
                {hasPermission('products.write') && model.unassignedProducts.length > 0 && (
                  <Button variant="secondary" size="sm" onClick={() => setInspectorTab('unassigned')}>
                    <Plus className="h-3.5 w-3.5" /> Add
                  </Button>
                )}
              </div>

              {/* Rack Counters */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border p-2" style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Products</div>
                  <div className="font-mono-num text-sm font-bold">{selectedRack.productCount}</div>
                </div>
                <div className="rounded-lg border p-2" style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Total Qty</div>
                  <div className="font-mono-num text-sm font-bold">{selectedRack.totalUnits}</div>
                </div>
                <div className="rounded-lg border p-2" style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Reserved</div>
                  <div className="font-mono-num text-sm font-bold">{selectedRack.reservedUnits}</div>
                </div>
              </div>

              {/* Zone Breakdown in Rack */}
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <Badge tone="neutral">Main Store: {selectedRack.zoneCounts.MAIN_STORE}</Badge>
                <Badge tone="warning">Godown: {selectedRack.zoneCounts.GODOWN}</Badge>
                <Badge tone="info">Cold: {selectedRack.zoneCounts.COLD_STORAGE}</Badge>
              </div>

              {/* Product Arrangement List */}
              {selectedRack.products.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed p-6 text-center space-y-2"
                  style={{ borderColor: 'var(--color-border-strong)' }}
                >
                  <p className="text-xs font-medium" style={{ color: 'var(--color-ink-muted)' }}>
                    No products are currently placed in {selectedRack.label}.
                  </p>
                  {hasPermission('products.write') && model.unassignedProducts.length > 0 && (
                    <Button size="sm" onClick={() => setInspectorTab('unassigned')}>
                      Assign Products to {selectedRack.label}
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-2 max-h-[430px] overflow-y-auto pr-1">
                  {selectedRack.products.map((p) => {
                    const isTarget = locatedProduct && Number(p.id) === Number(locatedProduct.id);
                    return (
                      <div
                        key={p.id}
                        onClick={() => setLocatedProduct(p)}
                        className={`rounded-xl border p-2.5 transition-all cursor-pointer ${
                          isTarget ? 'ring-2 ring-[var(--color-accent)]' : 'hover:border-[var(--color-border-strong)]'
                        }`}
                        style={{
                          backgroundColor: isTarget ? 'var(--color-accent-soft)' : 'var(--color-surface-subtle)',
                          borderColor: isTarget ? 'var(--color-accent)' : 'var(--color-border)',
                        }}
                      >
                        <div className="flex items-start gap-2.5">
                          <img
                            src={getProductImageUrl(p)}
                            alt={productName(p)}
                            className="w-11 h-11 rounded-lg object-cover border shrink-0"
                            style={{ borderColor: 'var(--color-border)' }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                to={`/products/${p.id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="text-xs font-semibold hover:underline leading-snug line-clamp-2"
                              >
                                {productName(p)}
                              </Link>
                              <Badge
                                tone={
                                  p.stockStatus === 'OK' ? 'success' : p.stockStatus === 'LOW' ? 'warning' : 'danger'
                                }
                              >
                                {p.displayQty} {unitCode(p.unit)}
                              </Badge>
                            </div>
                            <div className="font-mono-num text-[10px] mt-0.5" style={{ color: 'var(--color-ink-muted)' }}>
                              {p.sku} · {p.rackInfo.positionText}
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-1.5 mt-1.5">
                              <div className="flex flex-wrap gap-1 text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>
                                {p.byLocation.MAIN_STORE > 0 && <span>Floor: {p.byLocation.MAIN_STORE}</span>}
                                {p.byLocation.GODOWN > 0 && <span>· Godown: {p.byLocation.GODOWN}</span>}
                                {p.byLocation.COLD_STORAGE > 0 && <span>· Cold: {p.byLocation.COLD_STORAGE}</span>}
                                {p.totalAvail === 0 && <span>No active batch stock</span>}
                              </div>
                              <div className="flex items-center gap-1">
                                <Link
                                  to={`/products/${p.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="p-1 rounded hover:bg-[var(--color-surface)]"
                                  title="Open product detail"
                                >
                                  <OpenNewWindow className="h-3 w-3" />
                                </Link>
                                {hasPermission('products.write') && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openEditPosition(p);
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer hover:brightness-95"
                                    style={{
                                      backgroundColor: 'var(--color-surface)',
                                      borderColor: 'var(--color-border-strong)',
                                    }}
                                  >
                                    <EditPencil className="h-2.5 w-2.5" /> Move
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* Unassigned Products Tray */
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold">Products Without a Rack</div>
                {selectedRack && (
                  <span className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                    Target: <strong>{selectedRack.label}</strong>
                  </span>
                )}
              </div>

              <input
                type="search"
                value={unassignedSearch}
                onChange={(e) => setUnassignedSearch(e.target.value)}
                placeholder="Filter unassigned by name, SKU, category..."
                className="w-full rounded-lg border px-3 py-1.5 text-xs"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />

              {filteredUnassigned.length === 0 ? (
                <div className="p-6 text-center text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                  <CheckCircle className="h-6 w-6 mx-auto mb-1.5" style={{ color: 'var(--color-success)' }} />
                  All matching products are assigned to racks!
                </div>
              ) : (
                <div className="space-y-2 max-h-[450px] overflow-y-auto pr-1">
                  {filteredUnassigned.slice(0, 60).map((p) => {
                    const suggested = getSuggestedRackForProduct(p);
                    return (
                      <div
                        key={p.id}
                        className="rounded-xl border p-2.5 flex items-center justify-between gap-2"
                        style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={getProductImageUrl(p)}
                            alt={productName(p)}
                            className="w-9 h-9 rounded-md object-cover border shrink-0"
                            style={{ borderColor: 'var(--color-border)' }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{productName(p)}</div>
                            <div className="font-mono-num text-[10px] truncate" style={{ color: 'var(--color-ink-muted)' }}>
                              {p.sku} · {p.displayQty} {unitCode(p.unit)} · Suggest {suggested}
                            </div>
                          </div>
                        </div>

                        {hasPermission('products.write') && (
                          <div className="flex items-center gap-1 shrink-0">
                            {selectedRack && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => quickAssignToSelectedRack(p)}
                                title={`Place directly in ${selectedRack.label}`}
                              >
                                → {selectedRack.rackNumber != null ? `R${selectedRack.rackNumber}` : selectedRack.label}
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditPosition(p, suggested)}
                              aria-label={`Assign rack for ${p.name}`}
                            >
                              <EditPencil className="h-3 w-3" />
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {filteredUnassigned.length > 60 && (
                    <div className="text-[11px] text-center py-1" style={{ color: 'var(--color-ink-muted)' }}>
                      Showing first 60 of {filteredUnassigned.length}. Refine search to find specific items.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Edit Rack / Position Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={editTarget ? `Arrange Position: ${editTarget.name}` : 'Arrange Product Position'}
        size="sm"
      >
        <form onSubmit={handleSavePosition} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1.5">Quick-Pick Store Rack</label>
            <div className="grid grid-cols-5 gap-1.5 mb-2">
              {DEFAULT_RACK_NAMES.map((rName) => {
                const active = editForm.rack.trim().toLowerCase() === rName.toLowerCase();
                return (
                  <button
                    key={rName}
                    type="button"
                    onClick={() => setEditForm((f) => ({ ...f, rack: rName }))}
                    className="py-1.5 rounded-md border text-xs font-mono-num font-semibold cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--color-active-bg)' : 'var(--color-surface-subtle)',
                      color: active ? 'var(--color-active-fg)' : 'var(--color-ink)',
                      borderColor: active ? 'var(--color-active-bg)' : 'var(--color-border)',
                    }}
                  >
                    {rName.replace('Rack ', 'R')}
                  </button>
                );
              })}
            </div>
            <label className="block text-xs font-medium mb-1">Rack Name / Zone</label>
            <input
              type="text"
              value={editForm.rack}
              onChange={(e) => setEditForm((f) => ({ ...f, rack: e.target.value }))}
              placeholder="e.g. Rack 10 or Front Counter"
              className="w-full rounded-md border px-3 py-2 text-sm"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Shelf / Slot Number (Optional)</label>
            <input
              type="text"
              value={editForm.rackNo}
              onChange={(e) => setEditForm((f) => ({ ...f, rackNo: e.target.value }))}
              placeholder="e.g. 1001 or Top-2"
              className="w-full rounded-md border px-3 py-2 text-sm font-mono-num"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setEditForm({ rack: '', rackNo: '' })}
            >
              Clear Position
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingPos}>
                Save Position
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
