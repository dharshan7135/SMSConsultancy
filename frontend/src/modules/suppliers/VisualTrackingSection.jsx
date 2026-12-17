import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Eye,
  FileDown,
  PackageCheck,
  Phone,
  Plus,
  Sparkles,
} from 'lucide-react';
import { formatDateIN, formatINR } from '../../utils/formatters';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

const STAGE_INDEX = {
  TO_ORDER: 0,
  DELIVERY_IN_PROGRESS: 1,
  RECEIVED: 2,
  VERIFIED: 3,
};

const STAGE_ACCENTS = {
  TO_ORDER: {
    ring: 'var(--color-danger)',
    soft: 'var(--color-danger-soft)',
    ink: 'var(--color-danger)',
    bar: 'linear-gradient(90deg, var(--color-danger), var(--color-accent))',
  },
  DELIVERY_IN_PROGRESS: {
    ring: 'var(--color-warning)',
    soft: 'var(--color-warning-soft)',
    ink: 'var(--color-warning)',
    bar: 'linear-gradient(90deg, var(--color-warning), var(--color-accent))',
  },
  RECEIVED: {
    ring: 'var(--color-info)',
    soft: 'var(--color-info-soft)',
    ink: 'var(--color-info)',
    bar: 'linear-gradient(90deg, var(--color-info), var(--color-tertiary))',
  },
  VERIFIED: {
    ring: 'var(--color-success)',
    soft: 'var(--color-success-soft)',
    ink: 'var(--color-success)',
    bar: 'linear-gradient(90deg, var(--color-success), #34D399)',
  },
};

export function VisualTrackingSection({
  columns,
  orders,
  loading,
  movingOrderId,
  hasWritePermission,
  getTrackingStatus,
  onMoveOrderStatus,
  onInspectOrder,
  onDownloadPdf,
  onNewOrder,
  t,
  productName,
  unitCode,
}) {
  const [activeStage, setActiveStage] = useState('TO_ORDER');
  const [slideDirection, setSlideDirection] = useState('right');
  const [expandedOrderIds, setExpandedOrderIds] = useState(() => new Set());
  const [autoFollow, setAutoFollow] = useState(true);
  const [pendingStageByOrder, setPendingStageByOrder] = useState({});
  const [transitionBanner, setTransitionBanner] = useState(null);
  const timersRef = useRef([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach(clearTimeout);
    };
  }, []);

  const scheduleTimer = (fn, ms) => {
    const id = setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  };

  const ordersByStage = useMemo(() => {
    const grouped = {
      TO_ORDER: [],
      DELIVERY_IN_PROGRESS: [],
      RECEIVED: [],
      VERIFIED: [],
    };
    orders.forEach((o) => {
      const st = getTrackingStatus(o);
      if (grouped[st]) grouped[st].push(o);
    });
    return grouped;
  }, [orders, getTrackingStatus]);

  const stageTotals = useMemo(() => {
    const totals = {};
    columns.forEach((c) => {
      totals[c.key] = (ordersByStage[c.key] || []).reduce(
        (sum, o) => sum + Number(o.totalAmount || 0),
        0
      );
    });
    return totals;
  }, [columns, ordersByStage]);

  const switchStage = (nextStage) => {
    if (!nextStage || nextStage === activeStage) return;
    const prevIdx = STAGE_INDEX[activeStage] ?? 0;
    const nextIdx = STAGE_INDEX[nextStage] ?? 0;
    setSlideDirection(nextIdx >= prevIdx ? 'right' : 'left');
    setActiveStage(nextStage);
  };

  const toggleExpanded = (orderId) => {
    setExpandedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  const triggerStatusTransition = async (order, nextStage, receiveToStock = false) => {
    const currentStage = getTrackingStatus(order);
    if (currentStage === nextStage && !receiveToStock) return;
    if (movingOrderId === order.id || pendingStageByOrder[order.id]) return;

    const fromIdx = STAGE_INDEX[currentStage] ?? 0;
    const toIdx = STAGE_INDEX[nextStage] ?? 0;
    const direction = toIdx >= fromIdx ? 'right' : 'left';

    // Animate the card's journey bar smoothly toward the destination stage first
    setPendingStageByOrder((prev) => ({ ...prev, [order.id]: nextStage }));
    setTransitionBanner({
      poNumber: order.poNumber,
      fromStage: currentStage,
      toStage: nextStage,
    });

    await new Promise((resolve) => scheduleTimer(resolve, 240));
    await onMoveOrderStatus(order, nextStage, receiveToStock);

    setPendingStageByOrder((prev) => {
      const next = { ...prev };
      delete next[order.id];
      return next;
    });

    if (autoFollow && nextStage !== activeStage) {
      setSlideDirection(direction);
      setActiveStage(nextStage);
    }

    scheduleTimer(() => {
      setTransitionBanner((cur) => (cur?.poNumber === order.poNumber ? null : cur));
    }, 3200);
  };

  const activeCol = columns.find((c) => c.key === activeStage) || columns[0];
  const activeOrders = ordersByStage[activeStage] || [];
  const activeAccent = STAGE_ACCENTS[activeStage] || STAGE_ACCENTS.TO_ORDER;
  const ActiveColIcon = activeCol.icon;
  const activeStageIdx = STAGE_INDEX[activeStage] ?? 0;
  const pipelineWidthPct = ((activeStageIdx + 1) / columns.length) * 100;

  return (
    <div className="space-y-4">
      {/* Pipeline Header & 4 Inner Status Tabs */}
      <div className="erp-card p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg"
                style={{ backgroundColor: 'var(--color-accent-soft)', color: 'var(--color-accent-text)' }}
              >
                <Sparkles className="h-4 w-4" />
              </span>
              <h2 className="font-display text-base font-bold">
                {t('suppliers.visualTracking.title')}
              </h2>
            </div>
            <p className="text-xs mt-1" style={{ color: 'var(--color-ink-muted)' }}>
              {t('suppliers.visualTracking.subtitle')}
            </p>
          </div>

          <label
            className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer self-start sm:self-auto select-none transition-colors duration-200"
            style={{
              backgroundColor: autoFollow ? 'var(--color-accent-soft)' : 'var(--color-surface-subtle)',
              borderColor: autoFollow ? 'var(--color-accent)' : 'var(--color-border)',
              color: 'var(--color-ink)',
            }}
          >
            <input
              type="checkbox"
              checked={autoFollow}
              onChange={(e) => setAutoFollow(e.target.checked)}
              className="accent-[var(--color-accent)] cursor-pointer"
            />
            <span>{t('suppliers.visualTracking.autoFollow')}</span>
          </label>
        </div>

        {/* 4 Inner Status Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" role="tablist">
          {columns.map((col, idx) => {
            const Icon = col.icon;
            const isSelected = activeStage === col.key;
            const count = (ordersByStage[col.key] || []).length;
            const totalVal = stageTotals[col.key] || 0;
            const accent = STAGE_ACCENTS[col.key] || STAGE_ACCENTS.TO_ORDER;

            return (
              <button
                key={col.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => switchStage(col.key)}
                className="w-full rounded-xl border p-3.5 text-left transition-all duration-300 ease-out cursor-pointer relative overflow-hidden group"
                style={{
                  backgroundColor: isSelected ? 'var(--color-active-bg)' : 'var(--color-surface-subtle)',
                  color: isSelected ? 'var(--color-active-fg)' : 'var(--color-ink)',
                  borderColor: isSelected ? 'var(--color-active-border)' : 'var(--color-border)',
                  boxShadow: isSelected ? 'var(--shadow-2)' : 'none',
                  transform: isSelected ? 'translateY(-2px)' : 'translateY(0)',
                }}
              >
                <div
                  className="absolute top-0 left-0 right-0 h-1 transition-opacity duration-300"
                  style={{ backgroundImage: accent.bar, opacity: isSelected ? 1 : 0.35 }}
                />
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors duration-300"
                      style={{
                        backgroundColor: isSelected ? 'rgba(255,255,255,0.16)' : accent.soft,
                        color: isSelected ? 'var(--color-active-fg)' : accent.ink,
                      }}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                        Stage {idx + 1}
                      </div>
                      <div className="font-display text-sm font-bold truncate">
                        {t(`suppliers.stages.${col.key}`)}
                      </div>
                    </div>
                  </div>
                  <span
                    className="font-mono-num inline-flex items-center justify-center min-w-[26px] h-6 px-2 rounded-full text-xs font-bold transition-colors duration-300"
                    style={{
                      backgroundColor: isSelected ? 'var(--color-accent)' : 'var(--color-surface)',
                      color: isSelected ? 'var(--color-accent-ink)' : 'var(--color-ink)',
                      border: '1px solid var(--color-border)',
                    }}
                  >
                    {count}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center justify-between text-[11px]">
                  <span className="truncate opacity-80">
                    {t('suppliers.valueLabel')}:{' '}
                    <strong className="font-mono-num">{formatINR(totalVal)}</strong>
                  </span>
                  <ArrowRight
                    className={`h-3.5 w-3.5 shrink-0 transition-transform duration-300 ${
                      isSelected ? 'translate-x-0.5 opacity-100' : 'opacity-40 group-hover:translate-x-0.5'
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Continuous Smooth Pipeline Progress Bar */}
        <div
          className="h-1.5 w-full rounded-full overflow-hidden"
          style={{ backgroundColor: 'var(--color-surface-subtle)' }}
        >
          <div
            className="h-full rounded-full transition-all duration-300 ease-out"
            style={{
              width: `${pipelineWidthPct}%`,
              backgroundImage: activeAccent.bar,
            }}
          />
        </div>

        {/* Smooth Status Transition Route Pill */}
        {transitionBanner && (() => {
          const fromCol = columns.find((c) => c.key === transitionBanner.fromStage);
          const toCol = columns.find((c) => c.key === transitionBanner.toStage);
          const FromIcon = fromCol?.icon || ClipboardList;
          const ToIcon = toCol?.icon || CheckCircle2;
          return (
            <div
              className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 vt-banner-enter"
              style={{
                backgroundColor: 'var(--color-accent-soft)',
                borderColor: 'var(--color-accent)',
                color: 'var(--color-ink)',
              }}
            >
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="font-mono-num font-bold px-2 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)]">
                  {transitionBanner.poNumber}
                </span>
                <span className="inline-flex items-center gap-1 font-medium opacity-80">
                  <FromIcon className="h-3.5 w-3.5" />
                  {t(`suppliers.stages.${transitionBanner.fromStage}`)}
                </span>
                <ArrowRight className="h-3.5 w-3.5" style={{ color: 'var(--color-accent-text)' }} />
                <span className="inline-flex items-center gap-1 font-bold" style={{ color: 'var(--color-success)' }}>
                  <ToIcon className="h-3.5 w-3.5" />
                  {t(`suppliers.stages.${transitionBanner.toStage}`)}
                </span>
              </div>

              {activeStage !== transitionBanner.toStage && (
                <Button size="sm" variant="dark" onClick={() => switchStage(transitionBanner.toStage)}>
                  {t('suppliers.visualTracking.jumpToStage').replace(
                    '{stage}',
                    t(`suppliers.stages.${transitionBanner.toStage}`)
                  )}{' '}
                  <ArrowRight className="h-3 w-3" />
                </Button>
              )}
            </div>
          );
        })()}
      </div>

      {/* Active Inner Stage Panel */}
      <div
        key={activeStage}
        className={`space-y-3 ${
          slideDirection === 'right' ? 'vt-panel-enter-right' : 'vt-panel-enter-left'
        }`}
        role="tabpanel"
      >
        <div
          className="rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors duration-300"
          style={{
            backgroundColor: activeCol.headerBg,
            borderColor: activeCol.accentBorder,
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: 'var(--color-surface)',
                borderColor: activeCol.accentBorder,
                color: activeAccent.ink,
              }}
            >
              <ActiveColIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm sm:text-base font-bold">
                  {t(`suppliers.stages.${activeStage}`)}
                </h3>
                <Badge tone={activeCol.tone}>{activeOrders.length}</Badge>
              </div>
              <p className="text-xs truncate" style={{ color: 'var(--color-ink-muted)' }}>
                {t(`suppliers.stages.${activeStage}_DESC`)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div
                className="text-[10px] uppercase tracking-wider font-semibold"
                style={{ color: 'var(--color-ink-muted)' }}
              >
                {t('suppliers.valueLabel')}
              </div>
              <div className="font-mono-num text-sm font-bold">
                {formatINR(stageTotals[activeStage] || 0)}
              </div>
            </div>
            {activeStage === 'TO_ORDER' && hasWritePermission && (
              <Button size="sm" onClick={onNewOrder}>
                <Plus className="h-3.5 w-3.5" /> {t('suppliers.placeStockOrder')}
              </Button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[0, 1].map((n) => (
              <div key={n} className="erp-card h-56" />
            ))}
          </div>
        ) : activeOrders.length === 0 ? (
          <div
            className="erp-card border-dashed p-10 text-center space-y-2"
            style={{ borderColor: 'var(--color-border-strong)' }}
          >
            <div
              className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl"
              style={{ backgroundColor: activeAccent.soft, color: activeAccent.ink }}
            >
              <ActiveColIcon className="h-6 w-6" />
            </div>
            <div className="font-display text-sm font-bold">
              {t('suppliers.visualTracking.noOrdersTitle').replace(
                '{stage}',
                t(`suppliers.stages.${activeStage}`)
              )}
            </div>
            <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--color-ink-muted)' }}>
              {t('suppliers.visualTracking.noOrdersHint')}
            </p>
            {activeStage === 'TO_ORDER' && hasWritePermission && (
              <div className="pt-2">
                <Button size="sm" onClick={onNewOrder}>
                  <Plus className="h-3.5 w-3.5" /> {t('suppliers.placeStockOrder')}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {activeOrders.map((order) => {
              const isMoving = movingOrderId === order.id || Boolean(pendingStageByOrder[order.id]);
              const isExpanded = expandedOrderIds.has(order.id);
              const visualStage = pendingStageByOrder[order.id] || activeStage;
              const currentIdx = STAGE_INDEX[visualStage] ?? 0;
              const progressPct = (currentIdx / (columns.length - 1)) * 100;
              const cardAccent = STAGE_ACCENTS[visualStage] || activeAccent;

              const items = order.items || [];
              const totalOrderedUnits = items.reduce((s, it) => s + Number(it.orderedQty || 0), 0);
              const totalReceivedUnits = items.reduce((s, it) => s + Number(it.receivedQty || 0), 0);
              const fulfillmentPct =
                totalOrderedUnits > 0
                  ? Math.min(100, Math.round((totalReceivedUnits / totalOrderedUnits) * 100))
                  : 0;
              const hasUnreceived = items.some(
                (it) => Number(it.orderedQty) > Number(it.receivedQty || 0)
              );

              return (
                <article
                  key={order.id}
                  className="erp-card overflow-hidden transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-md"
                >
                  {/* Top Progress Bar */}
                  <div
                    className="h-1.5 w-full relative overflow-hidden"
                    style={{ backgroundColor: 'var(--color-surface-subtle)' }}
                  >
                    <div
                      className="h-full transition-all duration-300 ease-out"
                      style={{
                        width: `${Math.max(12, progressPct || 25)}%`,
                        backgroundImage: cardAccent.bar,
                      }}
                    />
                  </div>

                  <div className="p-4 space-y-3.5">
                    {/* PO Top Meta Row */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onInspectOrder(order)}
                            className="font-mono-num text-sm font-bold hover:underline cursor-pointer"
                          >
                            {order.poNumber}
                          </button>
                          <Badge tone={activeCol.tone}>{t(`suppliers.stages.${activeStage}`)}</Badge>
                        </div>
                        <div className="text-sm font-semibold truncate">
                          {order.supplier?.businessName || 'Supplier'}
                        </div>
                        <div
                          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]"
                          style={{ color: 'var(--color-ink-muted)' }}
                        >
                          {order.supplier?.phone && (
                            <span className="inline-flex items-center gap-1 font-mono-num">
                              <Phone className="h-3 w-3" /> {order.supplier.phone}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="h-3 w-3" /> Ordered {formatDateIN(order.orderDate)}
                          </span>
                          {order.expectedDate && activeStage !== 'VERIFIED' && (
                            <span
                              className="inline-flex items-center gap-1 font-medium"
                              style={{ color: 'var(--color-warning)' }}
                            >
                              ETA {formatDateIN(order.expectedDate)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-base font-bold">
                          {formatINR(order.totalAmount)}
                        </div>
                        <div className="text-[11px] font-mono-num" style={{ color: 'var(--color-ink-muted)' }}>
                          {items.length} item(s) · {totalOrderedUnits} qty
                        </div>
                      </div>
                    </div>

                    {/* Interactive 4-Step Order Journey Track */}
                    <div
                      className="rounded-xl border p-3"
                      style={{
                        backgroundColor: 'var(--color-surface-subtle)',
                        borderColor: 'var(--color-border)',
                      }}
                    >
                      <div
                        className="flex items-center justify-between text-[10px] font-semibold mb-2.5"
                        style={{ color: 'var(--color-ink-muted)' }}
                      >
                        <span>{t('suppliers.visualTracking.journeyTitle')}</span>
                        <span className="font-mono-num">{Math.round(progressPct)}% complete</span>
                      </div>

                      <div className="relative">
                        <div
                          className="absolute top-3.5 left-4 right-4 h-1 rounded-full"
                          style={{ backgroundColor: 'var(--color-border-strong)' }}
                        />
                        <div
                          className="absolute top-3.5 left-4 h-1 rounded-full transition-all duration-300 ease-out"
                          style={{
                            width: `calc(${progressPct}% - ${progressPct > 0 ? '2rem' : '0px'})`,
                            maxWidth: 'calc(100% - 2rem)',
                            backgroundImage: cardAccent.bar,
                          }}
                        />

                        <div className="relative grid grid-cols-4 gap-1">
                          {columns.map((stepCol, stepIdx) => {
                            const StepIcon = stepCol.icon;
                            const isDone = stepIdx < currentIdx;
                            const isCurrent = stepIdx === currentIdx;
                            const canClick = hasWritePermission && !isMoving && !isCurrent;

                            return (
                              <button
                                key={stepCol.key}
                                type="button"
                                disabled={!canClick}
                                onClick={() => triggerStatusTransition(order, stepCol.key, false)}
                                title={
                                  isCurrent
                                    ? t(`suppliers.stages.${stepCol.key}`)
                                    : `Move ${order.poNumber} to ${t(`suppliers.stages.${stepCol.key}`)}`
                                }
                                className={`flex flex-col items-center text-center group ${
                                  canClick ? 'cursor-pointer' : 'cursor-default'
                                }`}
                              >
                                <span
                                  className={`relative z-10 inline-flex h-7 w-7 items-center justify-center rounded-full border-2 transition-all duration-300 ${
                                    canClick ? 'group-hover:scale-110' : ''
                                  }`}
                                  style={{
                                    backgroundColor: isCurrent
                                      ? 'var(--color-active-bg)'
                                      : isDone
                                      ? 'var(--color-success)'
                                      : 'var(--color-surface)',
                                    borderColor: isCurrent
                                      ? 'var(--color-accent)'
                                      : isDone
                                      ? 'var(--color-success)'
                                      : 'var(--color-border-strong)',
                                    color: isCurrent
                                      ? 'var(--color-active-fg)'
                                      : isDone
                                      ? '#FFFFFF'
                                      : 'var(--color-ink-muted)',
                                  }}
                                >
                                  {isDone ? (
                                    <Check className="h-3.5 w-3.5" />
                                  ) : (
                                    <StepIcon className="h-3.5 w-3.5" />
                                  )}
                                </span>
                                <span
                                  className={`mt-1 text-[10px] leading-tight line-clamp-1 transition-opacity duration-200 ${
                                    isCurrent ? 'font-bold opacity-100' : 'font-medium opacity-75'
                                  }`}
                                >
                                  {t(`suppliers.stages.${stepCol.key}`)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Supply Items Preview with Smooth Progress Bars */}
                    <div className="space-y-2">
                      {items.slice(0, 2).map((it) => {
                        const ordQty = Number(it.orderedQty || 0);
                        const recQty = Number(it.receivedQty || 0);
                        const itemPct = ordQty > 0 ? Math.min(100, (recQty / ordQty) * 100) : 0;
                        return (
                          <div
                            key={it.id}
                            className="rounded-lg border px-3 py-2 text-xs space-y-1.5"
                            style={{ borderColor: 'var(--color-border)' }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold truncate">
                                {productName(it.product) || `Product #${it.productId}`}
                              </span>
                              <span className="font-mono-num font-bold shrink-0">
                                {ordQty} {unitCode(it.product?.unit)} · {formatINR(it.totalAmount)}
                              </span>
                            </div>
                            <div
                              className="flex items-center gap-2 text-[10px]"
                              style={{ color: 'var(--color-ink-muted)' }}
                            >
                              <div
                                className="flex-1 h-1.5 rounded-full overflow-hidden"
                                style={{ backgroundColor: 'var(--color-surface-subtle)' }}
                              >
                                <div
                                  className="h-full rounded-full transition-all duration-300 ease-out"
                                  style={{
                                    width: `${activeStage === 'VERIFIED' ? 100 : itemPct}%`,
                                    backgroundColor:
                                      activeStage === 'VERIFIED' || itemPct >= 100
                                        ? 'var(--color-success)'
                                        : 'var(--color-accent)',
                                  }}
                                />
                              </div>
                              <span className="font-mono-num shrink-0">
                                {recQty}/{ordQty} rec
                              </span>
                            </div>
                          </div>
                        );
                      })}
                      {items.length > 2 && !isExpanded && (
                        <button
                          type="button"
                          onClick={() => toggleExpanded(order.id)}
                          className="text-[11px] font-semibold hover:underline cursor-pointer"
                          style={{ color: 'var(--color-accent-text)' }}
                        >
                          +{items.length - 2} more product(s) — click to expand
                        </button>
                      )}
                    </div>

                    {/* Smooth Accordion: Expanded Full PO Details */}
                    <div className="vt-accordion-grid" data-open={isExpanded ? 'true' : 'false'}>
                      <div className="vt-accordion-inner">
                        <div className="pt-2 border-t space-y-3 text-xs" style={{ borderColor: 'var(--color-border)' }}>
                          <div
                            className="text-[11px] font-bold uppercase tracking-wider"
                            style={{ color: 'var(--color-ink-muted)' }}
                          >
                            {t('suppliers.visualTracking.lineItems')} ({items.length})
                          </div>
                          <div className="border rounded-lg overflow-hidden" style={{ borderColor: 'var(--color-border)' }}>
                            <table className="w-full text-left text-[11px]">
                              <thead
                                className="border-b"
                                style={{
                                  backgroundColor: 'var(--color-surface-subtle)',
                                  borderColor: 'var(--color-border)',
                                }}
                              >
                                <tr>
                                  <th className="p-2">Product</th>
                                  <th className="p-2 text-right">Ordered</th>
                                  <th className="p-2 text-right">Received</th>
                                  <th className="p-2 text-right">Rate</th>
                                  <th className="p-2 text-right">Total</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                                {items.map((it) => (
                                  <tr key={it.id}>
                                    <td className="p-2">
                                      <div className="font-medium">
                                        {productName(it.product) || `Product #${it.productId}`}
                                      </div>
                                      <div
                                        className="font-mono-num text-[10px]"
                                        style={{ color: 'var(--color-ink-muted)' }}
                                      >
                                        {it.product?.sku || ''}
                                      </div>
                                    </td>
                                    <td className="p-2 text-right font-mono-num">
                                      {Number(it.orderedQty)} {unitCode(it.product?.unit)}
                                    </td>
                                    <td className="p-2 text-right font-mono-num">
                                      {Number(it.receivedQty || 0)}
                                    </td>
                                    <td className="p-2 text-right font-mono-num">{formatINR(it.unitCost)}</td>
                                    <td className="p-2 text-right font-mono-num font-semibold">
                                      {formatINR(it.totalAmount)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-[11px]">
                            <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--color-surface-subtle)' }}>
                              <div style={{ color: 'var(--color-ink-muted)' }}>Subtotal</div>
                              <div className="font-mono-num font-bold">
                                {formatINR(order.subtotal || order.totalAmount)}
                              </div>
                            </div>
                            <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--color-surface-subtle)' }}>
                              <div style={{ color: 'var(--color-ink-muted)' }}>GST Tax</div>
                              <div className="font-mono-num font-bold">{formatINR(order.taxAmount || 0)}</div>
                            </div>
                            <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--color-surface-subtle)' }}>
                              <div style={{ color: 'var(--color-ink-muted)' }}>
                                {t('suppliers.visualTracking.receivedProgress')}
                              </div>
                              <div className="font-mono-num font-bold">{fulfillmentPct}%</div>
                            </div>
                          </div>
                          {order.notes && (
                            <div
                              className="rounded-lg p-2.5 text-[11px]"
                              style={{ backgroundColor: 'var(--color-surface-subtle)' }}
                            >
                              <span className="font-semibold">Notes: </span>
                              <span style={{ color: 'var(--color-ink-muted)' }}>{order.notes}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Card Footer Actions */}
                    <div
                      className="pt-3 border-t flex flex-wrap items-center justify-between gap-2"
                      style={{ borderColor: 'var(--color-border)' }}
                    >
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => toggleExpanded(order.id)}>
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform duration-200 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                          {isExpanded
                            ? t('suppliers.visualTracking.collapseDetails')
                            : t('suppliers.visualTracking.expandDetails')}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onInspectOrder(order)}
                          title="Open Order Modal"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onDownloadPdf(order)}
                          title="Download Order PDF"
                        >
                          <FileDown className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      {hasWritePermission && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {activeStage === 'RECEIVED' && hasUnreceived && (
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={isMoving}
                              onClick={() => triggerStatusTransition(order, 'VERIFIED', true)}
                            >
                              <PackageCheck className="h-3.5 w-3.5" />
                              {t('suppliers.verifyAndStockBtn')}
                            </Button>
                          )}
                          {activeCol.nextStatus && !(activeStage === 'RECEIVED' && hasUnreceived) && (
                            <Button
                              size="sm"
                              variant={activeCol.nextStatus === 'VERIFIED' ? 'primary' : 'dark'}
                              loading={isMoving}
                              onClick={() => triggerStatusTransition(order, activeCol.nextStatus, false)}
                            >
                              {activeCol.nextStatus === 'DELIVERY_IN_PROGRESS'
                                ? t('suppliers.placeOrderBtn')
                                : activeCol.nextStatus === 'RECEIVED'
                                ? t('suppliers.markReceivedBtn')
                                : t('suppliers.verifyOrderBtn')}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
