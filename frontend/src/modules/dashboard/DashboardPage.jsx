import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  ScanBarcode,
  Plus,
  TaskList,
  UserPlus,
  WarningTriangle,
  Alarm,
  ArrowRight,
  Refresh,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle,
  Circle,
  Wallet,
  ShoppingBag,
  MultiplePages,
  Coins,
} from 'iconoir-react';
import { api, getErrorMessage, DB_UPDATED_EVENT } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatINR, formatINRCompact, formatDateIN, formatDateTimeIN } from '../../utils/formatters';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { MorphingInfinity } from '@/components/loading-ui/morphing-infinity';
import { AnalyticsPage } from './AnalyticsPage';

const PIE_COLORS = ['var(--color-ink)', 'var(--color-accent)', 'var(--color-tertiary)', 'var(--color-success)', 'var(--color-warning)', 'var(--color-info)'];

const ACTIVITY_TONE = {
  SALE: { label: 'Sale', tone: 'success' },
  PURCHASE: { label: 'Purchase', tone: 'info' },
  ORDER: { label: 'Online', tone: 'accent' },
  COLLECTION: { label: 'Collection', tone: 'warning' },
};

export function DashboardPage() {
  const { hasPermission } = useAuth();
  const { t, lang, productName, categoryName } = useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('overview'); // overview | financials | operations
  const [checklistDismissed, setChecklistDismissed] = useState(false);

  const lastDashFetchRef = useRef(0);

  const loadDashboard = async ({ silent = false } = {}) => {
    lastDashFetchRef.current = Date.now();
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get('/analytics/dashboard');
      setData(res.data.data);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, 'Failed to load dashboard'));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    const onSync = () => loadDashboard({ silent: true });
    const onFocus = () => {
      if (Date.now() - lastDashFetchRef.current > 10000) {
        loadDashboard({ silent: true });
      }
    };
    window.addEventListener(DB_UPDATED_EVENT, onSync);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener(DB_UPDATED_EVENT, onSync);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <PageHeader title="Store Operations Cockpit" subtitle="Loading live store metrics..." />
        <MorphingInfinity className="size-24" containerClassName="min-h-[320px]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="erp-card p-8 text-center">
        <p className="text-sm font-medium" style={{ color: 'var(--color-danger)' }}>{error}</p>
        <Button variant="secondary" size="sm" onClick={loadDashboard} className="mt-3">
          Retry
        </Button>
      </div>
    );
  }

  const {
    kpis,
    financialSummary = {},
    setupChecklist = {},
    recentActivity = [],
    stockSummary = {},
    supplierOrderPipeline = {},
    charts,
    alerts,
  } = data;

  const checklistItems = [
    { key: 'hasProducts', label: 'Catalog Products', done: setupChecklist.hasProducts, to: '/products' },
    { key: 'hasSuppliers', label: 'Suppliers Added', done: setupChecklist.hasSuppliers, to: '/suppliers' },
    { key: 'hasCustomers', label: 'Customers Registered', done: setupChecklist.hasCustomers, to: '/customers' },
    { key: 'hasStaff', label: 'Staff Accounts', done: setupChecklist.hasStaff, to: '/employees' },
    { key: 'isStoreConfigured', label: 'Store & GST Profile', done: setupChecklist.isStoreConfigured, to: '/settings' },
  ];
  const completedChecks = checklistItems.filter((c) => c.done).length;
  const setupPct = Math.round((completedChecks / checklistItems.length) * 100);

  const kpiCards = [
    {
      label: t('dashboard.todayGrossProfit'),
      value: formatINR(kpis.todayGrossProfit),
      sub: t('dashboard.billsTodaySub', { count: kpis.todayTransactions }),
      tone: 'success',
    },
    {
      label: t('dashboard.toReceive'),
      value: formatINR(financialSummary.toReceive ?? kpis.outstandingCustomerCredit),
      sub: t('dashboard.customerReceivables'),
      tone: (financialSummary.toReceive ?? kpis.outstandingCustomerCredit) > 0 ? 'warning' : 'neutral',
      to: '/credit',
    },
    {
      label: t('dashboard.toGive'),
      value: formatINR(financialSummary.toGive ?? kpis.pendingSupplierPayments),
      sub: t('dashboard.supplierPayables'),
      tone: (financialSummary.toGive ?? kpis.pendingSupplierPayments) > 0 ? 'danger' : 'neutral',
      to: '/suppliers',
    },
    {
      label: t('dashboard.inventoryCostValue'),
      value: formatINRCompact(kpis.totalInventoryValue),
      sub: t('dashboard.activeSkus', { count: kpis.totalProducts }),
      tone: 'neutral',
      to: '/inventory',
    },
    {
      label: t('dashboard.lowStockSkus'),
      value: String(kpis.lowStockCount),
      sub: t('dashboard.belowMinThreshold'),
      tone: kpis.lowStockCount > 0 ? 'warning' : 'success',
      to: '/inventory?lowStockOnly=true',
    },
    {
      label: t('dashboard.nearExpiry30d'),
      value: String(kpis.nearingExpiryCount),
      sub: t('dashboard.fefoQueue'),
      tone: kpis.nearingExpiryCount > 0 ? 'danger' : 'success',
      to: '/inventory?tab=expiry',
    },
    {
      label: t('dashboard.onlineOrderQueue'),
      value: String(kpis.pendingOnlineOrders),
      sub: t('dashboard.pendingFulfillment'),
      tone: kpis.pendingOnlineOrders > 0 ? 'accent' : 'neutral',
      to: '/billing?tab=online',
    },
  ];

  const renderTrendPill = (pct, invert = false) => {
    const num = Number(pct || 0);
    const positive = invert ? num <= 0 : num >= 0;
    return (
      <span
        className="inline-flex items-center gap-0.5 text-[11px] font-mono-num font-semibold px-2 py-0.5 rounded-full"
        style={{
          backgroundColor: positive ? 'var(--color-success-soft)' : 'var(--color-danger-soft)',
          color: positive ? 'var(--color-success)' : 'var(--color-danger)',
        }}
      >
        {num >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
        {Math.abs(num)}% vs last mo
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: t('common.brandName') }, { label: t('nav.dashboard') }]}
        title={t('dashboard.title')}
        subtitle={t('dashboard.subtitle')}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={loadDashboard}>
              <Refresh className="h-3.5 w-3.5" /> {t('common.refresh')}
            </Button>
            {hasPermission('credit.manage') && (
              <Link to="/credit">
                <Button variant="secondary" size="sm">
                  <Coins className="h-3.5 w-3.5" /> {t('dashboard.collectDue')}
                </Button>
              </Link>
            )}
            {hasPermission('pos.access') && (
              <Link to="/billing">
                <Button size="sm">
                  <ScanBarcode className="h-3.5 w-3.5" /> {t('dashboard.openBilling')}
                </Button>
              </Link>
            )}
          </>
        }
      />

      {/* Setup Readiness Bar */}
      {!checklistDismissed && setupPct < 100 && (
        <div className="erp-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2">
              <Badge tone="accent">{setupPct}% Ready</Badge>
              <span className="text-sm font-semibold">Store Setup Readiness</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {checklistItems.map((item) => (
                <Link
                  key={item.key}
                  to={item.to}
                  className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-md border hover:bg-[var(--color-surface-hover)]"
                  style={{ borderColor: 'var(--color-border)' }}
                >
                  {item.done ? (
                    <CheckCircle className="h-3.5 w-3.5" style={{ color: 'var(--color-success)' }} />
                  ) : (
                    <Circle className="h-3.5 w-3.5" style={{ color: 'var(--color-ink-muted)' }} />
                  )}
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setChecklistDismissed(true)}
            className="text-xs font-medium self-start lg:self-center hover:underline cursor-pointer shrink-0"
            style={{ color: 'var(--color-ink-muted)' }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Segmented Workspace Tabs */}
      <div
        className="inline-flex p-1 rounded-xl border gap-1"
        style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
        role="tablist"
      >
        {[
          { id: 'overview', label: t('dashboard.tabs.overview'), allowed: true },
          { id: 'analytics', label: lang === 'ta' ? 'விற்பனை பகுப்பாய்வு & BI' : 'Sales Analytics & BI', allowed: hasPermission('reports.view') },
          { id: 'financials', label: t('dashboard.tabs.financials'), allowed: hasPermission('reports.financial') },
          { id: 'operations', label: t('dashboard.tabs.operations'), allowed: true },
        ].filter((tb) => tb.allowed).map((tb) => {
          const active = activeTab === tb.id;
          return (
            <button
              key={tb.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tb.id)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--color-active-bg)' : 'transparent',
                color: active ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
              }}
            >
              {tb.label}
            </button>
          );
        })}
      </div>

      {/* Hero KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Link to="/billing?tab=invoices" className="block">
          <div className="erp-card-dark p-4 h-full flex flex-col justify-between transition-transform hover:-translate-y-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--color-charcoal-muted)' }}>{t('dashboard.todaySales')}</span>
              <span
                className="px-2 py-0.5 rounded text-[10px] font-bold uppercase"
                style={{ backgroundColor: 'var(--color-accent)', color: 'var(--color-accent-ink)' }}
              >
                {t('dashboard.liveBadge')}
              </span>
            </div>
            <div className="mt-2 font-mono-num text-2xl font-bold text-white">
              {formatINR(kpis.todaySales)}
            </div>
            <div className="mt-2 text-xs" style={{ color: 'var(--color-charcoal-muted)' }}>
              {t('dashboard.completedBillsToday', { count: kpis.todayTransactions })}
            </div>
          </div>
        </Link>

        {kpiCards.map((k) => {
          const cardContent = (
            <div className="erp-card p-4 h-full flex flex-col justify-between transition-all hover:border-[var(--color-border-strong)] hover:-translate-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium" style={{ color: 'var(--color-ink-muted)' }}>
                  {k.label}
                </span>
                {k.to && <ArrowRight className="h-3.5 w-3.5 opacity-40 shrink-0" />}
              </div>
              <div className="mt-2 font-mono-num text-xl sm:text-2xl font-bold" style={{ color: 'var(--color-ink)' }}>
                {k.value}
              </div>
              <div className="mt-2">
                <Badge tone={k.tone}>{k.sub}</Badge>
              </div>
            </div>
          );
          return k.to ? (
            <Link key={k.label} to={k.to} className="block">
              {cardContent}
            </Link>
          ) : (
            <div key={k.label}>{cardContent}</div>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <>
          {/* Stock Health & Supplier Order Pipeline Summaries */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="erp-card p-4">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-bold">{t('dashboard.stockSummaryTitle')}</h2>
                  <p className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                    {t('dashboard.stockSummarySub', { count: stockSummary.totalSkus ?? kpis.totalProducts })}
                  </p>
                </div>
                <Link to="/inventory" className="text-xs font-semibold hover:underline" style={{ color: 'var(--color-accent-text)' }}>
                  {t('dashboard.manageStock')}
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <Link to="/inventory" className="erp-card-subtle p-2.5 hover:bg-[var(--color-surface-hover)]">
                  <div style={{ color: 'var(--color-ink-muted)' }}>{t('dashboard.healthyStock')}</div>
                  <div className="font-mono-num text-base font-bold mt-0.5" style={{ color: 'var(--color-success)' }}>
                    {stockSummary.inStockCount ?? Math.max(0, kpis.totalProducts - kpis.lowStockCount)}
                  </div>
                </Link>
                <Link to="/inventory?lowStockOnly=true" className="erp-card-subtle p-2.5 hover:bg-[var(--color-surface-hover)]">
                  <div style={{ color: 'var(--color-ink-muted)' }}>{t('dashboard.lowStock')}</div>
                  <div className="font-mono-num text-base font-bold mt-0.5" style={{ color: 'var(--color-warning)' }}>
                    {stockSummary.lowStockCount ?? kpis.lowStockCount}
                  </div>
                </Link>
                <Link to="/inventory?lowStockOnly=true" className="erp-card-subtle p-2.5 hover:bg-[var(--color-surface-hover)]">
                  <div style={{ color: 'var(--color-ink-muted)' }}>{t('dashboard.outOfStock')}</div>
                  <div className="font-mono-num text-base font-bold mt-0.5" style={{ color: 'var(--color-danger)' }}>
                    {stockSummary.outOfStockCount ?? 0}
                  </div>
                </Link>
                <Link to="/inventory?tab=expiry" className="erp-card-subtle p-2.5 hover:bg-[var(--color-surface-hover)]">
                  <div style={{ color: 'var(--color-ink-muted)' }}>{t('dashboard.expiringExp')}</div>
                  <div className="font-mono-num text-base font-bold mt-0.5" style={{ color: 'var(--color-danger)' }}>
                    {(stockSummary.expiringSoonCount ?? kpis.nearingExpiryCount) + (stockSummary.expiredCount ?? 0)}
                  </div>
                </Link>
              </div>
            </div>

            <div className="erp-card p-4">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-bold">{t('dashboard.supplierBoardTitle')}</h2>
                  <p className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                    {t('dashboard.supplierBoardSub')}
                  </p>
                </div>
                <Link to="/suppliers?tab=board" className="text-xs font-semibold hover:underline" style={{ color: 'var(--color-accent-text)' }}>
                  {t('dashboard.openBoard')}
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <Link to="/suppliers?tab=board" className="erp-card-subtle p-2.5 hover:bg-[var(--color-surface-hover)]">
                  <div style={{ color: 'var(--color-ink-muted)' }}>{t('dashboard.toOrder')}</div>
                  <div className="font-mono-num text-base font-bold mt-0.5">{supplierOrderPipeline.TO_ORDER ?? 0}</div>
                </Link>
                <Link to="/suppliers?tab=board" className="erp-card-subtle p-2.5 hover:bg-[var(--color-surface-hover)]">
                  <div style={{ color: 'var(--color-ink-muted)' }}>{t('dashboard.inDelivery')}</div>
                  <div className="font-mono-num text-base font-bold mt-0.5" style={{ color: 'var(--color-warning)' }}>
                    {supplierOrderPipeline.DELIVERY_IN_PROGRESS ?? 0}
                  </div>
                </Link>
                <Link to="/suppliers?tab=board" className="erp-card-subtle p-2.5 hover:bg-[var(--color-surface-hover)]">
                  <div style={{ color: 'var(--color-ink-muted)' }}>{t('dashboard.received')}</div>
                  <div className="font-mono-num text-base font-bold mt-0.5" style={{ color: 'var(--color-info)' }}>
                    {supplierOrderPipeline.RECEIVED ?? 0}
                  </div>
                </Link>
                <Link to="/suppliers?tab=board" className="erp-card-subtle p-2.5 hover:bg-[var(--color-surface-hover)]">
                  <div style={{ color: 'var(--color-ink-muted)' }}>{t('dashboard.verified')}</div>
                  <div className="font-mono-num text-base font-bold mt-0.5" style={{ color: 'var(--color-success)' }}>
                    {supplierOrderPipeline.VERIFIED ?? 0}
                  </div>
                </Link>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            {(() => {
              const trendDays = charts.dailyTrend || [];
              const totalRev14 = trendDays.reduce((s, d) => s + Number(d.revenue || 0), 0);
              const totalGp14 = trendDays.reduce((s, d) => s + Number(d.grossProfit || 0), 0);
              const marginPct14 = totalRev14 > 0 ? ((totalGp14 / totalRev14) * 100).toFixed(1) : '0.0';
              const peakDay = trendDays.reduce(
                (best, d) => (Number(d.revenue || 0) > Number(best?.revenue || 0) ? d : best),
                trendDays[0] || null
              );
              const formatAxisINR = (v) => {
                const n = Number(v || 0);
                if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
                if (n >= 1000) return `₹${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
                return `₹${Math.round(n)}`;
              };

              return (
                <div className="xl:col-span-8 erp-card p-5 min-w-0 flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold">{t('dashboard.trendTitle')}</h2>
                      <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                        {t('dashboard.trendSub')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('analytics')}
                      className="text-xs font-semibold hover:underline cursor-pointer"
                      style={{ color: 'var(--color-accent-text)' }}
                    >
                      {t('dashboard.openFullPl')}
                    </button>
                  </div>

                  {/* 14-Day Summary Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="erp-card-subtle px-3 py-2">
                      <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>14-Day Revenue</div>
                      <div className="font-mono-num text-sm font-bold mt-0.5">{formatINR(totalRev14)}</div>
                    </div>
                    <div className="erp-card-subtle px-3 py-2">
                      <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>14-Day Gross Profit</div>
                      <div className="font-mono-num text-sm font-bold mt-0.5" style={{ color: 'var(--color-success)' }}>
                        {formatINR(totalGp14)}
                      </div>
                    </div>
                    <div className="erp-card-subtle px-3 py-2">
                      <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>Avg Gross Margin</div>
                      <div className="font-mono-num text-sm font-bold mt-0.5">{marginPct14}%</div>
                    </div>
                    <div className="erp-card-subtle px-3 py-2">
                      <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                        Peak Day {peakDay?.label ? `(${peakDay.label})` : ''}
                      </div>
                      <div className="font-mono-num text-sm font-bold mt-0.5" style={{ color: 'var(--color-accent-text)' }}>
                        {formatINR(peakDay?.revenue || 0)}
                      </div>
                    </div>
                  </div>

                  {/* Responsive Chart filling remaining card height cleanly */}
                  <div className="flex-1 min-h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trendDays} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="dashRevGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--color-accent)" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="var(--color-accent)" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="dashGpGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--color-success)" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="var(--color-success)" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} tickMargin={6} />
                        <YAxis tick={{ fontSize: 11 }} width={48} tickFormatter={formatAxisINR} />
                        <Tooltip formatter={(val) => formatINR(val)} />
                        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          name="Sales Revenue"
                          stroke="var(--color-ink)"
                          fill="url(#dashRevGrad)"
                          strokeWidth={2.2}
                        />
                        <Area
                          type="monotone"
                          dataKey="grossProfit"
                          name="Gross Profit"
                          stroke="var(--color-success)"
                          fill="url(#dashGpGrad)"
                          strokeWidth={2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              );
            })()}

            {/* Operational Alert Rail */}
            <div className="xl:col-span-4 erp-card p-5 flex flex-col gap-5 min-w-0">
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-sm font-bold flex items-center gap-1.5">
                    <WarningTriangle className="h-4 w-4" style={{ color: 'var(--color-warning)' }} />
                    {t('dashboard.lowStockWatchlist')}
                  </h3>
                  <Link to="/inventory?lowStockOnly=true" className="text-xs font-semibold hover:underline" style={{ color: 'var(--color-accent-text)' }}>
                    {t('dashboard.viewAll')}
                  </Link>
                </div>
                {alerts.lowStockItems.length === 0 ? (
                  <p className="text-xs py-2" style={{ color: 'var(--color-ink-muted)' }}>{t('dashboard.allAboveThreshold')}</p>
                ) : (
                  <div className="divide-y text-xs" style={{ borderColor: 'var(--color-border)' }}>
                    {alerts.lowStockItems.map((item) => {
                      const recQty =
                        item.recommendedOrderQty ??
                        Math.max(10, Math.ceil(Math.max(Number(item.minStockLevel || 0) * 2, Number(item.minStockLevel || 0) + 10) - Number(item.availableStock || 0)));
                      return (
                        <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium truncate">{productName(item)}</div>
                            <div className="text-[11px] truncate" style={{ color: 'var(--color-ink-muted)' }}>
                              <span className="font-mono-num">{item.sku}</span>
                              {` · Need +${recQty}${item.unitShortCode ? ` ${item.unitShortCode}` : ''}`}
                              {item.preferredSupplier?.businessName ? ` · ${item.preferredSupplier.businessName}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Badge tone={item.availableStock === 0 ? 'danger' : 'warning'}>
                              {item.availableStock} / {item.minStockLevel}
                            </Badge>
                            <Link
                              to="/suppliers?newOrder=1"
                              className="rounded px-2 py-0.5 text-[11px] font-semibold border hover:opacity-80"
                              style={{ borderColor: 'var(--color-border)', color: 'var(--color-ink)' }}
                              title="Create supplier purchase order for required stock"
                            >
                              Reorder
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="border-t pt-4" style={{ borderColor: 'var(--color-border)' }}>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-sm font-bold flex items-center gap-1.5">
                    <Alarm className="h-4 w-4" style={{ color: 'var(--color-danger)' }} />
                    {t('dashboard.nearExpiryBatches')}
                  </h3>
                  <Link to="/inventory?tab=expiry" className="text-xs font-semibold hover:underline" style={{ color: 'var(--color-accent-text)' }}>
                    {t('dashboard.manageFefo')}
                  </Link>
                </div>
                {alerts.nearExpiryBatches.length === 0 ? (
                  <p className="text-xs py-2" style={{ color: 'var(--color-ink-muted)' }}>{t('dashboard.noExpiring30d')}</p>
                ) : (
                  <div className="divide-y text-xs" style={{ borderColor: 'var(--color-border)' }}>
                    {alerts.nearExpiryBatches.map((b) => (
                      <div key={b.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium truncate">{productName(b.product)}</div>
                          <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                            {b.batchNumber} · {Number(b.availableQty)} left
                          </div>
                        </div>
                        <Badge tone={new Date(b.expiryDate) <= new Date() ? 'danger' : 'warning'}>
                          {formatDateIN(b.expiryDate)}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Recent Store Activity Feed */}
          <div className="erp-card p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-base font-bold">{t('dashboard.recentActivityTitle')}</h2>
                <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                  {t('dashboard.recentActivitySub')}
                </p>
              </div>
              <Link to="/billing?tab=invoices" className="text-xs font-semibold hover:underline" style={{ color: 'var(--color-accent-text)' }}>
                {t('dashboard.viewSalesLog')}
              </Link>
            </div>
            {recentActivity.length === 0 ? (
              <p className="py-6 text-center text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                No store activity recorded yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {recentActivity.map((act) => {
                  const meta = ACTIVITY_TONE[act.type] || { label: act.type, tone: 'neutral' };
                  return (
                    <Link
                      key={act.id}
                      to={act.to}
                      className="flex items-center justify-between gap-3 rounded-lg border p-3 hover:bg-[var(--color-surface-subtle)] transition-colors"
                      style={{ borderColor: 'var(--color-border)' }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{act.title}</div>
                          <div className="text-[11px] truncate" style={{ color: 'var(--color-ink-muted)' }}>
                            {act.subtitle} · {formatDateTimeIN(act.timestamp)}
                          </div>
                        </div>
                      </div>
                      <div className="font-mono-num text-xs font-bold shrink-0">{formatINR(act.amount)}</div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* TAB: SALES ANALYTICS & BI */}
      {activeTab === 'analytics' && <AnalyticsPage embedded />}

      {/* TAB 2: FINANCIALS & CASHFLOW */}
      {activeTab === 'financials' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="erp-card p-4 space-y-2">
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                <span>This Month Sales</span>
                <MultiplePages className="h-4 w-4" />
              </div>
              <div className="font-mono-num text-2xl font-bold">{formatINR(financialSummary.thisMonthRevenue)}</div>
              {renderTrendPill(financialSummary.revenueTrendPct)}
            </div>
            <div className="erp-card p-4 space-y-2">
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                <span>This Month Purchases</span>
                <TaskList className="h-4 w-4" />
              </div>
              <div className="font-mono-num text-2xl font-bold">{formatINR(financialSummary.thisMonthPurchases)}</div>
              {renderTrendPill(financialSummary.purchasesTrendPct, true)}
            </div>
            <div className="erp-card p-4 space-y-2">
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                <span>Operating Expenses</span>
                <Wallet className="h-4 w-4" />
              </div>
              <div className="font-mono-num text-2xl font-bold">{formatINR(financialSummary.thisMonthExpenses)}</div>
              {renderTrendPill(financialSummary.expensesTrendPct, true)}
            </div>
            <div className="erp-card-dark p-4 space-y-2">
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--color-charcoal-muted)' }}>
                <span>Net Monthly Cashflow</span>
                <ShoppingBag className="h-4 w-4" style={{ color: 'var(--color-accent)' }} />
              </div>
              <div className="font-mono-num text-2xl font-bold text-white">
                {formatINR(financialSummary.netMonthlyCashflow)}
              </div>
              <span className="text-[11px]" style={{ color: 'var(--color-charcoal-muted)' }}>Sales minus purchases &amp; expenses</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="erp-card p-5 min-w-0">
              <h2 className="text-base font-bold mb-1">Monthly Revenue (6 Months)</h2>
              <p className="text-xs mb-4" style={{ color: 'var(--color-ink-muted)' }}>
                Completed POS and online store billing
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.monthlyRevenue}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val) => formatINR(val)} />
                    <Bar dataKey="revenue" name="Monthly Revenue" fill="var(--color-accent)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="erp-card p-5 min-w-0">
              <h2 className="text-base font-bold mb-1">Payment Method Mix (14 Days)</h2>
              <p className="text-xs mb-4" style={{ color: 'var(--color-ink-muted)' }}>
                Cash, UPI, Card, and Credit tender breakdown
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.paymentDistribution} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="method" type="category" width={74} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val) => formatINR(val)} />
                    <Bar dataKey="amount" name="Collected" fill="var(--color-ink)" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: OPERATIONS & MIX */}
      {activeTab === 'operations' && (
        <div className="space-y-5">
          {/* Quick Operational Bar */}
          <div className="erp-card p-3.5 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider px-2" style={{ color: 'var(--color-ink-muted)' }}>
              Quick Launch:
            </span>
            {hasPermission('pos.access') && (
              <Link to="/billing"><Button size="sm"><ScanBarcode className="h-3.5 w-3.5" /> Create New Bill</Button></Link>
            )}
            {hasPermission('products.write') && (
              <Link to="/inventory?new=1"><Button variant="secondary" size="sm"><Plus className="h-3.5 w-3.5" /> Add Product</Button></Link>
            )}
            {hasPermission('purchases.write') && (
              <Link to="/suppliers?newOrder=1"><Button variant="secondary" size="sm"><TaskList className="h-3.5 w-3.5" /> Order from Supplier</Button></Link>
            )}
            {hasPermission('customers.write') && (
              <Link to="/customers?new=1"><Button variant="secondary" size="sm"><UserPlus className="h-3.5 w-3.5" /> Add Customer</Button></Link>
            )}
            {hasPermission('inventory.view') && (
              <Link to="/inventory?lowStockOnly=true"><Button variant="secondary" size="sm"><WarningTriangle className="h-3.5 w-3.5" /> View Low Stock</Button></Link>
            )}
            {hasPermission('orders.view') && (
              <Link to="/billing?tab=online"><Button variant="secondary" size="sm"><Alarm className="h-3.5 w-3.5" /> Online Orders</Button></Link>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="erp-card p-5 min-w-0">
              <h2 className="text-base font-bold mb-1">Weekly Sales Comparison</h2>
              <p className="text-xs mb-3" style={{ color: 'var(--color-ink-muted)' }}>Current 7d vs previous 7d</p>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.weeklyComparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val) => formatINR(val)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="currentWeek" name="This Week" fill="var(--color-ink)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="previousWeek" name="Prev Week" fill="var(--color-border-strong)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="erp-card p-5 min-w-0">
              <h2 className="text-base font-bold mb-3">{t('dashboard.categorySales')}</h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={charts.categorySales.map((c) => ({ ...c, displayName: categoryName(c.name) }))} dataKey="value" nameKey="displayName" cx="50%" cy="50%" outerRadius={78} label={({ displayName }) => String(displayName).slice(0, 12)}>
                      {charts.categorySales.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => formatINR(val)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="erp-card p-5 min-w-0">
              <h2 className="text-base font-bold mb-3">{t('dashboard.topSelling')}</h2>
              <div className="divide-y text-xs" style={{ borderColor: 'var(--color-border)' }}>
                {charts.topSellingProducts.length === 0 ? (
                  <p className="py-6 text-center" style={{ color: 'var(--color-ink-muted)' }}>No sales data yet.</p>
                ) : (
                  charts.topSellingProducts.map((p) => (
                    <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{productName(p)}</div>
                        <div style={{ color: 'var(--color-ink-muted)' }}>{p.qty} units sold</div>
                      </div>
                      <div className="font-mono-num font-semibold shrink-0">{formatINR(p.revenue)}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
