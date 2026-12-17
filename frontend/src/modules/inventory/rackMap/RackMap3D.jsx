import { useRef, useState } from 'react';
import {
  Undo,
  ZoomIn,
  ZoomOut,
  Compass,
  MapPin,
  Box3dCenter,
  Eye,
} from 'iconoir-react';
import { useLanguage } from '../../../contexts/LanguageContext';

const CAMERA_PRESETS = {
  iso: { label: 'Isometric', rotX: 54, rotZ: -32, zoom: 0.92 },
  front: { label: 'Front Aisle', rotX: 68, rotZ: -6, zoom: 0.98 },
  top: { label: 'Top 3D', rotX: 28, rotZ: 0, zoom: 0.88 },
};

const TIER_LEVELS = [16, 44, 72]; // Z heights (px) of the 3 shelf decks inside each 3D rack

function getBoxPalette(status, isTarget) {
  if (isTarget) {
    return {
      front: '#FFB020',
      top: '#FFD166',
      side: '#D98E04',
      border: '#14213D',
    };
  }
  if (status === 'OK') {
    return {
      front: '#227C4D',
      top: '#34A86A',
      side: '#175434',
      border: 'rgba(20,33,61,0.28)',
    };
  }
  if (status === 'LOW') {
    return {
      front: '#D98A16',
      top: '#F5B041',
      side: '#A8660A',
      border: 'rgba(20,33,61,0.28)',
    };
  }
  return {
    front: '#C43B38',
    top: '#E0605D',
    side: '#8F2422',
    border: 'rgba(20,33,61,0.28)',
  };
}

function RackUnit3D({
  rack,
  x,
  y,
  isSelected,
  isLocated,
  locatedProduct,
  dimmed,
  onSelectRack,
  onHoverInfo,
}) {
  const { productName } = useLanguage();
  const width = 108;
  const depth = 46;
  const height = 96;

  // Distribute up to 9 products across 3 shelf tiers (3 crates per tier)
  const visibleProducts = rack.products.slice(0, 9);
  const tiers = [[], [], []];
  visibleProducts.forEach((p, idx) => {
    tiers[idx % 3].push(p);
  });

  const frameColor = isLocated
    ? '#FFB020'
    : isSelected
    ? '#14213D'
    : rack.productCount > 0
    ? '#2C467A'
    : '#948B7B';

  const frameSide = isLocated
    ? '#C98408'
    : isSelected
    ? '#0B1325'
    : rack.productCount > 0
    ? '#1B2E52'
    : '#766E60';

  const headerBg = isLocated
    ? '#FFB020'
    : isSelected
    ? '#14213D'
    : rack.productCount > 0
    ? '#1B2E52'
    : '#6E6659';

  const headerFg = isLocated ? '#14213D' : '#F1ECE3';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${rack.label}: ${rack.productCount} products, ${rack.totalUnits} units`}
      onClick={(e) => {
        e.stopPropagation();
        onSelectRack(rack.id);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectRack(rack.id);
        }
      }}
      onMouseEnter={() =>
        onHoverInfo({
          title: rack.label,
          subtitle: `${rack.productCount} products · ${rack.totalUnits} units`,
          sub2: rack.categories[0] || rack.hintLabel,
        })
      }
      onMouseLeave={() => onHoverInfo(null)}
      className="cursor-pointer transition-opacity duration-200"
      style={{
        position: 'absolute',
        left: `${x}px`,
        top: `${y}px`,
        width: `${width}px`,
        height: `${depth}px`,
        transformStyle: 'preserve-3d',
        transform: isLocated ? 'translateZ(8px)' : isSelected ? 'translateZ(4px)' : 'translateZ(0px)',
        opacity: dimmed ? 0.35 : 1,
      }}
    >
      {/* Floor Shadow & Selection Aura */}
      <div
        style={{
          position: 'absolute',
          inset: '-8px',
          borderRadius: '10px',
          background: isLocated
            ? 'radial-gradient(circle, rgba(255,176,32,0.58) 0%, rgba(255,176,32,0.08) 70%)'
            : isSelected
            ? 'radial-gradient(circle, rgba(20,33,61,0.34) 0%, rgba(20,33,61,0.05) 75%)'
            : 'rgba(20,33,61,0.14)',
          boxShadow: isLocated ? '0 0 24px rgba(255,176,32,0.75)' : 'none',
          transform: 'translateZ(1px)',
          pointerEvents: 'none',
        }}
      />

      {/* Base Plinth */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: frameSide,
          border: `1px solid ${frameColor}`,
          transform: 'translateZ(4px)',
        }}
      />

      {/* Back Panel of Rack */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: `${width}px`,
          height: `${height}px`,
          background: `linear-gradient(180deg, ${frameColor} 0%, ${frameSide} 100%)`,
          opacity: 0.92,
          transformOrigin: 'top left',
          transform: 'rotateX(-90deg)',
          border: '1px solid rgba(255,255,255,0.12)',
        }}
      />

      {/* Left Upright Wall */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: `${depth}px`,
          height: `${height}px`,
          backgroundColor: frameSide,
          transformOrigin: 'top left',
          transform: 'rotateZ(90deg) rotateX(-90deg)',
          border: '1px solid rgba(255,255,255,0.12)',
        }}
      />

      {/* Right Upright Wall */}
      <div
        style={{
          position: 'absolute',
          left: `${width}px`,
          top: 0,
          width: `${depth}px`,
          height: `${height}px`,
          backgroundColor: frameColor,
          transformOrigin: 'top left',
          transform: 'rotateZ(90deg) rotateX(-90deg)',
          border: '1px solid rgba(255,255,255,0.16)',
        }}
      />

      {/* 3 Physical Shelf Decks + 3D Product Crates */}
      {TIER_LEVELS.map((zHeight, tierIdx) => {
        const tierItems = tiers[tierIdx] || [];
        return (
          <div
            key={tierIdx}
            style={{
              position: 'absolute',
              left: '3px',
              top: '3px',
              width: `${width - 6}px`,
              height: `${depth - 5}px`,
              transformStyle: 'preserve-3d',
              transform: `translateZ(${zHeight}px)`,
            }}
          >
            {/* Shelf Board */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: '#DDD4C4',
                border: '1px solid rgba(20,33,61,0.22)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5)',
              }}
            />
            {/* Shelf Front Lip */}
            <div
              style={{
                position: 'absolute',
                left: 0,
                bottom: 0,
                width: '100%',
                height: '4px',
                backgroundColor: frameColor,
                transformOrigin: 'bottom left',
                transform: 'rotateX(90deg)',
              }}
            />

            {/* 3D Product Crates sitting on this shelf */}
            {tierItems.map((prod, itemIdx) => {
              const isTarget = locatedProduct && Number(prod.id) === Number(locatedProduct.id);
              const pal = getBoxPalette(prod.stockStatus, isTarget);
              const boxW = 24;
              const boxD = 22;
              const boxH = isTarget ? 21 : 16;
              const boxX = 8 + itemIdx * 30;
              const boxY = 10;

              return (
                <div
                  key={prod.id}
                  onMouseEnter={(e) => {
                    e.stopPropagation();
                    onHoverInfo({
                      title: productName(prod),
                      subtitle: `${rack.label}${prod.rackInfo.shelfCode ? ` · Shelf ${prod.rackInfo.shelfCode}` : ''}`,
                      sub2: `${prod.displayQty} units · ${prod.stockStatus === 'OK' ? 'In Stock' : prod.stockStatus === 'LOW' ? 'Low Stock' : 'Out of Stock'}`,
                    });
                  }}
                  style={{
                    position: 'absolute',
                    left: `${boxX}px`,
                    top: `${boxY}px`,
                    width: `${boxW}px`,
                    height: `${boxD}px`,
                    transformStyle: 'preserve-3d',
                    transform: 'translateZ(1px)',
                  }}
                >
                  {/* Top face */}
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      backgroundColor: pal.top,
                      border: `1px solid ${pal.border}`,
                      transform: `translateZ(${boxH}px)`,
                      boxShadow: isTarget ? '0 0 12px rgba(255,176,32,0.95)' : 'none',
                    }}
                  />
                  {/* Front face */}
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      bottom: 0,
                      width: `${boxW}px`,
                      height: `${boxH}px`,
                      backgroundColor: pal.front,
                      border: `1px solid ${pal.border}`,
                      transformOrigin: 'bottom left',
                      transform: 'rotateX(90deg)',
                    }}
                  />
                  {/* Right side face */}
                  <div
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: 0,
                      width: `${boxH}px`,
                      height: `${boxD}px`,
                      backgroundColor: pal.side,
                      border: `1px solid ${pal.border}`,
                      transformOrigin: 'top right',
                      transform: 'rotateY(-90deg)',
                    }}
                  />
                </div>
              );
            })}
          </div>
        );
      })}

      {/* Top Roof Cap */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: frameColor,
          border: '1px solid rgba(255,255,255,0.2)',
          transform: `translateZ(${height}px)`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span
          className="font-mono-num text-[10px] font-bold tracking-wide"
          style={{ color: '#F1ECE3', opacity: 0.9 }}
        >
          {rack.label}
        </span>
      </div>

      {/* Upright Front Header Sign (Billboard Facing Customer) */}
      <div
        style={{
          position: 'absolute',
          left: '4px',
          bottom: '-1px',
          width: `${width - 8}px`,
          height: '24px',
          backgroundColor: headerBg,
          color: headerFg,
          border: '1px solid rgba(255,255,255,0.28)',
          borderRadius: '4px',
          transformOrigin: 'bottom left',
          transform: `translateZ(${height - 10}px) rotateX(90deg)`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 6px',
          boxShadow: '0 2px 6px rgba(0,0,0,0.25)',
        }}
      >
        <span className="font-display text-[10px] font-bold truncate">{rack.label}</span>
        <span className="font-mono-num text-[9px] font-bold opacity-90">
          {rack.productCount}·{rack.totalUnits}u
        </span>
      </div>

      {/* Floating 3D Locator Beacon when target product is here */}
      {isLocated && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: `translate(-50%, -50%) translateZ(${height + 26}px) rotateX(-55deg)`,
            transformStyle: 'preserve-3d',
            pointerEvents: 'none',
          }}
        >
          <div
            className="px-2.5 py-1 rounded-full text-[10px] font-extrabold shadow-lg whitespace-nowrap flex items-center gap-1 animate-bounce"
            style={{
              backgroundColor: '#FFB020',
              color: '#14213D',
              border: '2px solid #14213D',
            }}
          >
            <MapPin className="h-3 w-3" /> HERE
          </div>
        </div>
      )}
    </div>
  );
}

export function RackMap3D({
  racks,
  selectedRackId,
  locatedProduct,
  matchedRackIds,
  locationTotals,
  onSelectRack,
}) {
  const [camera, setCamera] = useState(CAMERA_PRESETS.iso);
  const [hoverInfo, setHoverInfo] = useState(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, startRotX: 54, startRotZ: -32 });

  const hasFilterHighlight = Boolean(locatedProduct || (matchedRackIds && matchedRackIds.size > 0));

  const aisleARacks = racks.filter((r) => r.aisle === 'Aisle A');
  const aisleBRacks = racks.filter((r) => r.aisle === 'Aisle B');
  const extraRacks = racks.filter((r) => r.aisle !== 'Aisle A' && r.aisle !== 'Aisle B');

  const floorCols = Math.max(5, aisleARacks.length, aisleBRacks.length, extraRacks.length);
  const floorWidth = Math.max(660, floorCols * 126 + 56);
  const floorDepth = extraRacks.length > 0 ? 450 : 350;

  const handlePointerDown = (e) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startRotX: camera.rotX,
      startRotZ: camera.rotZ,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setCamera((c) => ({
      ...c,
      rotZ: Math.max(-70, Math.min(70, dragRef.current.startRotZ - dx * 0.28)),
      rotX: Math.max(22, Math.min(76, dragRef.current.startRotX - dy * 0.22)),
    }));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.06 : 0.06;
    setCamera((c) => ({ ...c, zoom: Math.max(0.62, Math.min(1.38, Number((c.zoom + delta).toFixed(2)))) }));
  };

  const renderRackPositioned = (rack, colIndex, rowY) => {
    const x = 36 + colIndex * 126;
    const isLocated = Boolean(
      locatedProduct && rack.products.some((p) => Number(p.id) === Number(locatedProduct.id))
    );
    const isTarget = isLocated || Boolean(matchedRackIds && matchedRackIds.has(rack.id));
    return (
      <RackUnit3D
        key={rack.id}
        rack={rack}
        x={x}
        y={rowY}
        isSelected={selectedRackId === rack.id}
        isLocated={isLocated}
        locatedProduct={locatedProduct}
        dimmed={hasFilterHighlight && !isTarget && selectedRackId !== rack.id}
        onSelectRack={onSelectRack}
        onHoverInfo={setHoverInfo}
      />
    );
  };

  return (
    <div className="erp-card overflow-hidden">
      {/* 3D Controls Header */}
      <div
        className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
        style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
      >
        <div className="flex items-center gap-2 text-xs">
          <Box3dCenter className="h-4 w-4" style={{ color: 'var(--color-accent-text)' }} />
          <span className="font-semibold">Interactive 3D Store View</span>
          <span className="hidden sm:inline text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
            · Drag to orbit · Click any rack to inspect
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {Object.entries(CAMERA_PRESETS).map(([key, preset]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCamera(preset)}
              className="px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors hover:brightness-95"
              style={{
                backgroundColor:
                  Math.abs(camera.rotX - preset.rotX) < 3 && Math.abs(camera.rotZ - preset.rotZ) < 3
                    ? 'var(--color-active-bg)'
                    : 'var(--color-surface)',
                color:
                  Math.abs(camera.rotX - preset.rotX) < 3 && Math.abs(camera.rotZ - preset.rotZ) < 3
                    ? 'var(--color-active-fg)'
                    : 'var(--color-ink)',
                borderColor: 'var(--color-border-strong)',
              }}
            >
              {preset.label}
            </button>
          ))}
          <div className="inline-flex items-center rounded-md border overflow-hidden" style={{ borderColor: 'var(--color-border-strong)' }}>
            <button
              type="button"
              onClick={() => setCamera((c) => ({ ...c, zoom: Math.max(0.62, Number((c.zoom - 0.1).toFixed(2))) }))}
              className="p-1.5 cursor-pointer hover:bg-[var(--color-surface-hover)]"
              style={{ backgroundColor: 'var(--color-surface)' }}
              aria-label="Zoom out 3D view"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="px-2 font-mono-num text-[11px] font-semibold" style={{ backgroundColor: 'var(--color-surface)' }}>
              {Math.round(camera.zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setCamera((c) => ({ ...c, zoom: Math.min(1.38, Number((c.zoom + 0.1).toFixed(2))) }))}
              className="p-1.5 cursor-pointer hover:bg-[var(--color-surface-hover)]"
              style={{ backgroundColor: 'var(--color-surface)' }}
              aria-label="Zoom in 3D view"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setCamera(CAMERA_PRESETS.iso)}
            className="p-1.5 rounded-md border cursor-pointer hover:bg-[var(--color-surface-hover)]"
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border-strong)' }}
            title="Reset 3D camera"
            aria-label="Reset 3D camera"
          >
            <Undo className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 3D Viewport Stage */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
        className="relative w-full h-[460px] sm:h-[520px] overflow-hidden select-none cursor-grab active:cursor-grabbing flex items-center justify-center"
        style={{
          perspective: '1400px',
          background:
            'radial-gradient(circle at 50% 35%, rgba(255,176,32,0.10), transparent 55%), linear-gradient(180deg, var(--color-surface-subtle) 0%, var(--color-bg) 100%)',
        }}
      >
        {/* Top-left Compass & Zone HUD */}
        <div
          className="absolute top-3 left-3 z-20 rounded-lg border px-2.5 py-1.5 text-[11px] flex items-center gap-2 pointer-events-none backdrop-blur-sm"
          style={{
            backgroundColor: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
            opacity: 0.92,
          }}
        >
          <Compass className="h-3.5 w-3.5" style={{ color: 'var(--color-accent-text)' }} />
          <span className="font-mono-num">
            Tilt {Math.round(camera.rotX)}° · Yaw {Math.round(camera.rotZ)}°
          </span>
        </div>

        {/* Floating Hover Inspector Pill */}
        {hoverInfo && (
          <div
            className="absolute top-3 right-3 z-20 rounded-xl border px-3 py-2 text-xs shadow-md pointer-events-none max-w-[240px]"
            style={{
              backgroundColor: 'var(--color-charcoal)',
              color: 'var(--color-charcoal-ink)',
              borderColor: 'var(--color-charcoal-border)',
            }}
          >
            <div className="font-bold truncate">{hoverInfo.title}</div>
            <div className="font-mono-num text-[11px] opacity-90">{hoverInfo.subtitle}</div>
            {hoverInfo.sub2 && <div className="text-[10px] opacity-75 truncate">{hoverInfo.sub2}</div>}
          </div>
        )}

        {/* Bottom Legend Strip */}
        <div
          className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none"
        >
          <div
            className="rounded-lg border px-2.5 py-1 text-[11px] flex flex-wrap items-center gap-3"
            style={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'var(--color-border)',
              opacity: 0.94,
            }}
          >
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: '#227C4D' }} /> In Stock
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: '#D98A16' }} /> Low
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: '#C43B38' }} /> Out
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: '#FFB020' }} /> Located
            </span>
          </div>

          <div
            className="rounded-lg border px-2.5 py-1 text-[11px] inline-flex items-center gap-1.5"
            style={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'var(--color-border)',
              opacity: 0.94,
            }}
          >
            <Eye className="h-3 w-3" />
            <span>3-Tier Shelves · Click rack to view contents</span>
          </div>
        </div>

        {/* 3D Isometric Store Floor Plane */}
        <div
          style={{
            position: 'relative',
            width: `${floorWidth}px`,
            height: `${floorDepth}px`,
            transformStyle: 'preserve-3d',
            transform: `scale(${camera.zoom}) rotateX(${camera.rotX}deg) rotateZ(${camera.rotZ}deg)`,
            transition: dragRef.current.active ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Extruded Floor Thickness — Front Edge */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              bottom: 0,
              width: `${floorWidth}px`,
              height: '18px',
              backgroundColor: '#14213D',
              transformOrigin: 'bottom left',
              transform: 'rotateX(90deg)',
              borderBottom: '2px solid #0B1325',
            }}
          />
          {/* Extruded Floor Thickness — Right Edge */}
          <div
            style={{
              position: 'absolute',
              right: 0,
              top: 0,
              width: '18px',
              height: `${floorDepth}px`,
              backgroundColor: '#1E2F54',
              transformOrigin: 'top right',
              transform: 'rotateY(-90deg)',
            }}
          />

          {/* Main Store Floor Surface */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '14px',
              backgroundColor: '#FAF7F2',
              backgroundImage:
                'linear-gradient(to right, rgba(20,33,61,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(20,33,61,0.08) 1px, transparent 1px)',
              backgroundSize: '36px 36px',
              border: '2px solid #14213D',
              boxShadow: '0 26px 50px rgba(20,33,61,0.28)',
              transform: 'translateZ(0px)',
            }}
          />

          {/* Back Bay Marker: Godown & Cold Storage Strip */}
          <div
            style={{
              position: 'absolute',
              left: '20px',
              top: '16px',
              right: '20px',
              height: '44px',
              borderRadius: '8px',
              background: 'linear-gradient(90deg, rgba(180,110,0,0.12) 0%, rgba(13,123,116,0.12) 100%)',
              border: '1px dashed rgba(20,33,61,0.28)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 16px',
              color: '#14213D',
              transform: 'translateZ(1px)',
              pointerEvents: 'none',
            }}
          >
            <span className="text-[11px] font-bold tracking-wide uppercase">
              Godown Bay ({locationTotals?.GODOWN?.units ?? 0} units)
            </span>
            <span className="text-[11px] font-bold tracking-wide uppercase">
              Cold Storage ({locationTotals?.COLD_STORAGE?.units ?? 0} units)
            </span>
          </div>

          {/* Aisle Corridor Label */}
          <div
            style={{
              position: 'absolute',
              left: '36px',
              top: '154px',
              right: '36px',
              height: '28px',
              borderRadius: '6px',
              backgroundColor: 'rgba(20,33,61,0.05)',
              border: '1px dashed rgba(20,33,61,0.18)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.1em',
              color: '#46536E',
              textTransform: 'uppercase',
              transform: 'translateZ(1px)',
              pointerEvents: 'none',
            }}
          >
            Main Store Walking Aisle
          </div>

          {/* Front Store Entrance & Billing Strip */}
          <div
            style={{
              position: 'absolute',
              left: '20px',
              bottom: '12px',
              right: '20px',
              height: '32px',
              borderRadius: '8px',
              backgroundColor: '#14213D',
              color: '#F1ECE3',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 16px',
              fontSize: '11px',
              fontWeight: 700,
              transform: 'translateZ(2px)',
              pointerEvents: 'none',
            }}
          >
            <span>Billing Counters &amp; Store Entrance</span>
            <span style={{ color: '#FFB020' }}>
              Main Floor: {locationTotals?.MAIN_STORE?.units ?? 0} units
            </span>
          </div>

          {/* 3D Racks — Aisle A (Racks 1-5) */}
          {aisleARacks.map((rack, idx) => renderRackPositioned(rack, idx, 84))}

          {/* 3D Racks — Aisle B (Racks 6-10) */}
          {aisleBRacks.map((rack, idx) => renderRackPositioned(rack, idx, 206))}

          {/* Extra Custom Racks if present */}
          {extraRacks.map((rack, idx) => renderRackPositioned(rack, idx, 312))}
        </div>
      </div>
    </div>
  );
}
