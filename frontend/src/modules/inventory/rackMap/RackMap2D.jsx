import { useRef } from 'react';
import {
  MapPin,
  Package,
  Garage,
  SnowFlake,
  Shop,
  CheckCircle,
  WarningTriangle,
  XmarkCircle,
} from 'iconoir-react';
import { useLanguage } from '../../../contexts/LanguageContext';

function getRackHealth(rack) {
  if (rack.productCount === 0) return 'EMPTY';
  if (rack.outOfStockCount > 0 && rack.healthyCount === 0) return 'OUT';
  if (rack.outOfStockCount > 0 || rack.lowStockCount > 0) return 'WARN';
  return 'OK';
}

function StatusDot({ status }) {
  const color =
    status === 'OK'
      ? 'var(--color-success)'
      : status === 'LOW'
      ? 'var(--color-warning)'
      : 'var(--color-danger)';
  return <span className="inline-block h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: color }} />;
}

function RackBayCard({
  rack,
  isSelected,
  locatedProduct,
  hasMatch,
  dimmed,
  onSelectRack,
  onSelectProduct,
  cardRef,
}) {
  const { productName } = useLanguage();
  const health = getRackHealth(rack);
  const containsLocated = Boolean(
    locatedProduct && rack.products.some((p) => Number(p.id) === Number(locatedProduct.id))
  );

  const borderColor = containsLocated
    ? 'var(--color-accent)'
    : isSelected
    ? 'var(--color-ink)'
    : hasMatch
    ? 'var(--color-accent)'
    : 'var(--color-border)';

  return (
    <div
      ref={cardRef}
      role="button"
      tabIndex={0}
      onClick={() => onSelectRack(rack.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectRack(rack.id);
        }
      }}
      className={`relative rounded-xl border p-3 text-left transition-all duration-200 cursor-pointer flex flex-col justify-between gap-2.5 ${
        containsLocated ? 'ring-2 ring-[var(--color-accent)] shadow-lg' : isSelected ? 'shadow-md' : 'hover:shadow-sm'
      } ${dimmed ? 'opacity-40' : 'opacity-100'}`}
      style={{
        backgroundColor: containsLocated
          ? 'var(--color-accent-soft)'
          : isSelected
          ? 'var(--color-surface)'
          : rack.productCount === 0
          ? 'var(--color-surface-subtle)'
          : 'var(--color-surface)',
        borderColor,
        borderWidth: containsLocated || isSelected ? '2px' : '1px',
      }}
    >
      {containsLocated && (
        <span
          className="absolute -top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shadow-sm animate-bounce"
          style={{ backgroundColor: 'var(--color-accent)', color: 'var(--color-accent-ink)' }}
        >
          <MapPin className="h-3 w-3" /> LOCATED
        </span>
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-display font-bold text-sm truncate" style={{ color: 'var(--color-ink)' }}>
              {rack.label}
            </span>
            {health === 'OK' && <CheckCircle className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--color-success)' }} />}
            {health === 'WARN' && <WarningTriangle className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--color-warning)' }} />}
            {health === 'OUT' && <XmarkCircle className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--color-danger)' }} />}
          </div>
          <div className="text-[11px] truncate" style={{ color: 'var(--color-ink-muted)' }}>
            {rack.categories[0] || rack.hintLabel}
          </div>
        </div>

        <div className="text-right shrink-0">
          <div
            className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-md border"
            style={{
              backgroundColor: rack.productCount > 0 ? 'var(--color-active-bg)' : 'var(--color-surface)',
              color: rack.productCount > 0 ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
              borderColor: rack.productCount > 0 ? 'var(--color-active-bg)' : 'var(--color-border)',
            }}
          >
            {rack.totalUnits} qty
          </div>
          <div className="font-mono-num text-[10px] mt-0.5" style={{ color: 'var(--color-ink-muted)' }}>
            {rack.productCount} {rack.productCount === 1 ? 'item' : 'items'}
          </div>
        </div>
      </div>

      {/* Product Arrangement Shelves */}
      {rack.productCount === 0 ? (
        <div
          className="rounded-lg border border-dashed py-4 px-2 text-center text-[11px]"
          style={{ borderColor: 'var(--color-border-strong)', color: 'var(--color-ink-muted)' }}
        >
          Empty bay · Click to assign
        </div>
      ) : (
        <div className="space-y-1">
          {rack.products.slice(0, 4).map((p) => {
            const isTarget = locatedProduct && Number(p.id) === Number(locatedProduct.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectRack(rack.id);
                  onSelectProduct?.(p);
                }}
                className={`w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-md border text-[11px] transition-colors cursor-pointer ${
                  isTarget ? 'font-bold shadow-xs' : 'hover:brightness-95'
                }`}
                style={{
                  backgroundColor: isTarget ? 'var(--color-accent)' : 'var(--color-surface-subtle)',
                  color: isTarget ? 'var(--color-accent-ink)' : 'var(--color-ink)',
                  borderColor: isTarget ? 'var(--color-ink)' : 'var(--color-border)',
                }}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <StatusDot status={p.stockStatus} />
                  <span className="truncate">{productName(p)}</span>
                </span>
                <span className="font-mono-num text-[10px] shrink-0 opacity-85">
                  {p.rackInfo.shelfCode ? `#${p.rackInfo.shelfCode} · ` : ''}
                  {p.displayQty}
                </span>
              </button>
            );
          })}
          {rack.products.length > 4 && (
            <div className="text-[10px] font-semibold px-1 pt-0.5" style={{ color: 'var(--color-ink-muted)' }}>
              +{rack.products.length - 4} more in this rack…
            </div>
          )}
        </div>
      )}

      {/* Health Proportion Bar */}
      {rack.productCount > 0 && (
        <div className="h-1.5 w-full rounded-full overflow-hidden flex" style={{ backgroundColor: 'var(--color-surface-subtle)' }}>
          {rack.healthyCount > 0 && (
            <div
              style={{
                width: `${(rack.healthyCount / rack.productCount) * 100}%`,
                backgroundColor: 'var(--color-success)',
              }}
            />
          )}
          {rack.lowStockCount > 0 && (
            <div
              style={{
                width: `${(rack.lowStockCount / rack.productCount) * 100}%`,
                backgroundColor: 'var(--color-warning)',
              }}
            />
          )}
          {rack.outOfStockCount > 0 && (
            <div
              style={{
                width: `${(rack.outOfStockCount / rack.productCount) * 100}%`,
                backgroundColor: 'var(--color-danger)',
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

export function RackMap2D({
  racks,
  selectedRackId,
  locatedProduct,
  matchedRackIds,
  locationTotals,
  onSelectRack,
  onSelectProduct,
}) {
  const rackRefs = useRef({});
  const hasFilterHighlight = Boolean(locatedProduct || (matchedRackIds && matchedRackIds.size > 0));

  const aisleARacks = racks.filter((r) => r.aisle === 'Aisle A');
  const aisleBRacks = racks.filter((r) => r.aisle === 'Aisle B');
  const specialRacks = racks.filter((r) => r.aisle !== 'Aisle A' && r.aisle !== 'Aisle B');

  const jumpToRack = (rackId) => {
    onSelectRack(rackId);
    const el = rackRefs.current[rackId];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Compact Minimap Radar Strip */}
      <div className="erp-card p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-semibold inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" style={{ color: 'var(--color-accent-text)' }} />
            Quick Minimap Radar — Click any bay to jump
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--color-success)' }} /> In Stock
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--color-warning)' }} /> Low Stock
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--color-danger)' }} /> Empty Stock
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm border" style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border-strong)' }} /> Unassigned
            </span>
          </div>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
          {racks.map((rack) => {
            const health = getRackHealth(rack);
            const active = selectedRackId === rack.id;
            const isLocated = locatedProduct && rack.products.some((p) => Number(p.id) === Number(locatedProduct.id));
            const dotColor =
              health === 'OK'
                ? 'var(--color-success)'
                : health === 'WARN'
                ? 'var(--color-warning)'
                : health === 'OUT'
                ? 'var(--color-danger)'
                : 'var(--color-border-strong)';
            return (
              <button
                key={rack.id}
                type="button"
                onClick={() => jumpToRack(rack.id)}
                className={`rounded-lg border px-2 py-1.5 text-center transition-all cursor-pointer ${
                  isLocated ? 'ring-2 ring-[var(--color-accent)]' : ''
                }`}
                style={{
                  backgroundColor: isLocated
                    ? 'var(--color-accent)'
                    : active
                    ? 'var(--color-active-bg)'
                    : 'var(--color-surface-subtle)',
                  color: isLocated
                    ? 'var(--color-accent-ink)'
                    : active
                    ? 'var(--color-active-fg)'
                    : 'var(--color-ink)',
                  borderColor: isLocated ? 'var(--color-ink)' : active ? 'var(--color-active-bg)' : 'var(--color-border)',
                }}
                title={`${rack.label}: ${rack.productCount} products, ${rack.totalUnits} units`}
              >
                <div className="flex items-center justify-center gap-1">
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: isLocated ? 'var(--color-ink)' : dotColor }} />
                  <span className="font-mono-num text-[11px] font-bold truncate">
                    {rack.rackNumber != null ? `R${rack.rackNumber}` : rack.label.slice(0, 4)}
                  </span>
                </div>
                <div className="font-mono-num text-[10px] opacity-80">{rack.productCount}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Store Floor 2D Blueprint */}
      <div
        className="erp-card p-4 space-y-4"
        style={{
          backgroundImage: 'radial-gradient(var(--color-border) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
        }}
      >
        {/* Back Zone: Godown & Cold Storage Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div
            className="rounded-xl border px-3.5 py-2.5 flex items-center justify-between"
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border-strong)' }}
          >
            <div className="flex items-center gap-2">
              <Garage className="h-4 w-4" style={{ color: 'var(--color-warning)' }} />
              <div>
                <div className="text-xs font-bold">Backroom Godown Bay</div>
                <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>Reserve & bulk stock</div>
              </div>
            </div>
            <div className="text-right font-mono-num">
              <div className="text-xs font-bold">{locationTotals?.GODOWN?.units ?? 0} units</div>
              <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>
                {locationTotals?.GODOWN?.products ?? 0} SKUs
              </div>
            </div>
          </div>

          <div
            className="rounded-xl border px-3.5 py-2.5 flex items-center justify-between"
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border-strong)' }}
          >
            <div className="flex items-center gap-2">
              <SnowFlake className="h-4 w-4" style={{ color: 'var(--color-upi)' }} />
              <div>
                <div className="text-xs font-bold">Cold Storage Zone</div>
                <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>Dairy & chilled batches</div>
              </div>
            </div>
            <div className="text-right font-mono-num">
              <div className="text-xs font-bold">{locationTotals?.COLD_STORAGE?.units ?? 0} units</div>
              <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>
                {locationTotals?.COLD_STORAGE?.products ?? 0} SKUs
              </div>
            </div>
          </div>
        </div>

        {/* Main Store Aisles */}
        <div className="space-y-4">
          {/* Aisle A */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span
                className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border"
                style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', color: 'var(--color-ink-muted)' }}
              >
                Aisle A · Front & Fresh Staples (Racks 1–5)
              </span>
              <div className="flex-1 h-px" style={{ backgroundColor: 'var(--color-border)' }} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5">
              {aisleARacks.map((rack) => {
                const isTargetRack =
                  (locatedProduct && rack.products.some((p) => Number(p.id) === Number(locatedProduct.id))) ||
                  (matchedRackIds && matchedRackIds.has(rack.id));
                return (
                  <RackBayCard
                    key={rack.id}
                    rack={rack}
                    isSelected={selectedRackId === rack.id}
                    locatedProduct={locatedProduct}
                    hasMatch={Boolean(matchedRackIds?.has(rack.id))}
                    dimmed={hasFilterHighlight && !isTargetRack && selectedRackId !== rack.id}
                    onSelectRack={onSelectRack}
                    onSelectProduct={onSelectProduct}
                    cardRef={(el) => {
                      rackRefs.current[rack.id] = el;
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Walking Corridor Divider */}
          <div
            className="rounded-lg border border-dashed py-1.5 px-3 text-center text-[11px] font-medium tracking-wide"
            style={{
              backgroundColor: 'var(--color-surface-subtle)',
              borderColor: 'var(--color-border-strong)',
              color: 'var(--color-ink-muted)',
            }}
          >
            ← Main Customer & Trolley Walkway →
          </div>

          {/* Aisle B */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span
                className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border"
                style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', color: 'var(--color-ink-muted)' }}
              >
                Aisle B · Snacks, Personal & Home Care (Racks 6–10)
              </span>
              <div className="flex-1 h-px" style={{ backgroundColor: 'var(--color-border)' }} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5">
              {aisleBRacks.map((rack) => {
                const isTargetRack =
                  (locatedProduct && rack.products.some((p) => Number(p.id) === Number(locatedProduct.id))) ||
                  (matchedRackIds && matchedRackIds.has(rack.id));
                return (
                  <RackBayCard
                    key={rack.id}
                    rack={rack}
                    isSelected={selectedRackId === rack.id}
                    locatedProduct={locatedProduct}
                    hasMatch={Boolean(matchedRackIds?.has(rack.id))}
                    dimmed={hasFilterHighlight && !isTargetRack && selectedRackId !== rack.id}
                    onSelectRack={onSelectRack}
                    onSelectProduct={onSelectProduct}
                    cardRef={(el) => {
                      rackRefs.current[rack.id] = el;
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Custom / Special Racks if any */}
          {specialRacks.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border"
                  style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', color: 'var(--color-ink-muted)' }}
                >
                  Additional Custom Racks
                </span>
                <div className="flex-1 h-px" style={{ backgroundColor: 'var(--color-border)' }} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                {specialRacks.map((rack) => {
                  const isTargetRack =
                    (locatedProduct && rack.products.some((p) => Number(p.id) === Number(locatedProduct.id))) ||
                    (matchedRackIds && matchedRackIds.has(rack.id));
                  return (
                    <RackBayCard
                      key={rack.id}
                      rack={rack}
                      isSelected={selectedRackId === rack.id}
                      locatedProduct={locatedProduct}
                      hasMatch={Boolean(matchedRackIds?.has(rack.id))}
                      dimmed={hasFilterHighlight && !isTargetRack && selectedRackId !== rack.id}
                      onSelectRack={onSelectRack}
                      onSelectProduct={onSelectProduct}
                      cardRef={(el) => {
                        rackRefs.current[rack.id] = el;
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Front Entrance & Billing Counter Landmark */}
        <div
          className="rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: 'var(--color-charcoal)',
            color: 'var(--color-charcoal-ink)',
            borderColor: 'var(--color-charcoal-border)',
          }}
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <Shop className="h-4 w-4" style={{ color: 'var(--color-accent)' }} />
            Store Entrance &amp; POS Billing Counters
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] opacity-85">
            <Package className="h-3.5 w-3.5" />
            Main Store Stock: <strong className="font-mono-num">{locationTotals?.MAIN_STORE?.units ?? 0} units</strong>
          </span>
        </div>
      </div>
    </div>
  );
}
