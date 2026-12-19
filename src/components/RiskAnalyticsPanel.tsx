import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Clock, ShieldCheck, TrendingDown } from 'lucide-react';

export type TimeRangeKey = '24h' | '7d' | '30d';
export type ConflictCategory = 'all' | 'cross' | 'blindspot' | 'pedestrian' | 'tailgate';

interface TrendRow {
  label: string;
  critical: number;
  caution: number;
  avgTtc: number;
  cross: number;
  blindspot: number;
  pedestrian: number;
  tailgate: number;
}

const DATA_BY_RANGE: Record<TimeRangeKey, TrendRow[]> = {
  '24h': [
    { label: '00:00', critical: 2, caution: 6, avgTtc: 3.4, cross: 3, blindspot: 2, pedestrian: 1, tailgate: 2 },
    { label: '03:00', critical: 1, caution: 4, avgTtc: 3.7, cross: 2, blindspot: 1, pedestrian: 1, tailgate: 1 },
    { label: '06:00', critical: 5, caution: 11, avgTtc: 2.9, cross: 6, blindspot: 4, pedestrian: 3, tailgate: 3 },
    { label: '09:00', critical: 14, caution: 26, avgTtc: 2.1, cross: 15, blindspot: 9, pedestrian: 8, tailgate: 8 },
    { label: '12:00', critical: 8, caution: 18, avgTtc: 2.6, cross: 10, blindspot: 6, pedestrian: 5, tailgate: 5 },
    { label: '15:00', critical: 10, caution: 21, avgTtc: 2.4, cross: 11, blindspot: 7, pedestrian: 7, tailgate: 6 },
    { label: '18:00', critical: 17, caution: 31, avgTtc: 1.9, cross: 18, blindspot: 11, pedestrian: 10, tailgate: 9 },
    { label: '21:00', critical: 9, caution: 17, avgTtc: 2.5, cross: 10, blindspot: 6, pedestrian: 5, tailgate: 5 },
  ],
  '7d': [
    { label: 'Mon', critical: 46, caution: 92, avgTtc: 2.3, cross: 52, blindspot: 31, pedestrian: 28, tailgate: 27 },
    { label: 'Tue', critical: 42, caution: 88, avgTtc: 2.4, cross: 48, blindspot: 29, pedestrian: 26, tailgate: 27 },
    { label: 'Wed', critical: 51, caution: 98, avgTtc: 2.2, cross: 56, blindspot: 33, pedestrian: 30, tailgate: 30 },
    { label: 'Thu', critical: 48, caution: 95, avgTtc: 2.3, cross: 53, blindspot: 32, pedestrian: 29, tailgate: 29 },
    { label: 'Fri', critical: 62, caution: 114, avgTtc: 1.9, cross: 68, blindspot: 39, pedestrian: 35, tailgate: 34 },
    { label: 'Sat', critical: 54, caution: 103, avgTtc: 2.1, cross: 58, blindspot: 34, pedestrian: 37, tailgate: 28 },
    { label: 'Sun', critical: 35, caution: 71, avgTtc: 2.6, cross: 39, blindspot: 24, pedestrian: 23, tailgate: 20 },
  ],
  '30d': [
    { label: 'Wk 1', critical: 328, caution: 642, avgTtc: 2.2, cross: 365, blindspot: 215, pedestrian: 204, tailgate: 186 },
    { label: 'Wk 2', critical: 304, caution: 608, avgTtc: 2.3, cross: 340, blindspot: 202, pedestrian: 192, tailgate: 178 },
    { label: 'Wk 3', critical: 276, caution: 564, avgTtc: 2.5, cross: 312, blindspot: 184, pedestrian: 176, tailgate: 168 },
    { label: 'Wk 4', critical: 249, caution: 521, avgTtc: 2.7, cross: 286, blindspot: 172, pedestrian: 161, tailgate: 151 },
  ],
};

const CATEGORY_SCALE: Record<ConflictCategory, { label: string; factor: number; ttcShift: number }> = {
  all: { label: 'All Conflicts', factor: 1, ttcShift: 0 },
  cross: { label: 'Cross-Traffic', factor: 0.39, ttcShift: -0.2 },
  blindspot: { label: 'Blind Spot', factor: 0.24, ttcShift: 0.1 },
  pedestrian: { label: 'Pedestrian', factor: 0.19, ttcShift: -0.3 },
  tailgate: { label: 'Tailgate', factor: 0.18, ttcShift: 0.2 },
};

export interface RiskAnalyticsPanelProps {
  sessionOverspeedCount?: number;
  compact?: boolean;
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: CustomTooltipPayloadItem[];
}

function AnalyticsTooltip({ active, label, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-white/15 bg-[#070B14]/95 px-3 py-2.5 text-xs shadow-xl backdrop-blur-md">
      <p className="font-semibold text-white mb-1.5">{label}</p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={String(entry.dataKey)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || '#38BDF8' }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-semibold text-white tabular-nums">
              {entry.dataKey === 'avgTtc' ? `${entry.value} s` : entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RiskAnalyticsPanel({
  sessionOverspeedCount = 0,
  compact = false,
}: RiskAnalyticsPanelProps) {
  const [range, setRange] = useState<TimeRangeKey>('24h');
  const [category, setCategory] = useState<ConflictCategory>('all');

  const chartData = useMemo(() => {
    const base = DATA_BY_RANGE[range];
    const cfg = CATEGORY_SCALE[category];
    return base.map((row) => {
      const critical = Math.max(0, Math.round(row.critical * cfg.factor));
      const caution = Math.max(0, Math.round(row.caution * cfg.factor));
      const avgTtc = Math.max(1.1, Number((row.avgTtc + cfg.ttcShift).toFixed(1)));
      return {
        label: row.label,
        critical,
        caution,
        total: critical + caution,
        avgTtc,
      };
    });
  }, [range, category]);

  const breakdownData = useMemo(() => {
    const base = DATA_BY_RANGE[range];
    const totals = base.reduce(
      (acc, row) => ({
        cross: acc.cross + row.cross,
        blindspot: acc.blindspot + row.blindspot,
        pedestrian: acc.pedestrian + row.pedestrian,
        tailgate: acc.tailgate + row.tailgate,
      }),
      { cross: 0, blindspot: 0, pedestrian: 0, tailgate: 0 }
    );
    return [
      { name: 'Cross-Traffic', count: totals.cross, fill: '#EF4444' },
      { name: 'Blind Spot', count: totals.blindspot, fill: '#F59E0B' },
      { name: 'Pedestrian', count: totals.pedestrian, fill: '#38BDF8' },
      { name: 'Tailgate', count: totals.tailgate, fill: '#94A3B8' },
    ];
  }, [range]);

  const summary = useMemo(() => {
    const totalCritical = chartData.reduce((s, r) => s + r.critical, 0);
    const totalCaution = chartData.reduce((s, r) => s + r.caution, 0);
    const total = totalCritical + totalCaution;
    const criticalShare = total > 0 ? Math.round((totalCritical / total) * 100) : 0;
    const minTtc = chartData.reduce((m, r) => Math.min(m, r.avgTtc), Infinity);
    const peakRow = chartData.reduce((best, r) => (r.total > best.total ? r : best), chartData[0]);
    return {
      total,
      totalCritical,
      totalCaution,
      criticalShare,
      minTtc: Number.isFinite(minTtc) ? minTtc.toFixed(1) : '—',
      peakLabel: peakRow?.label ?? '—',
    };
  }, [chartData]);

  const sessionAlerts = sessionOverspeedCount;

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0E1525] p-5 sm:p-6 flex flex-col gap-6">
      {/* Header & Interactive Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-400 mb-1">
            Sample Intersection Corridor Study · Live session alerts tracked separately
          </p>
          <h3 className="text-xl sm:text-2xl font-semibold text-white">
            Predictive Collision Risk Trends
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1 p-1 rounded-lg bg-[#070B14] border border-white/10"
            role="group"
            aria-label="Time range"
          >
            {(
              [
                ['24h', '24 Hours'],
                ['7d', '7 Days'],
                ['30d', '30 Days'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[34px] whitespace-nowrap shrink-0 ${
                  range === key
                    ? 'bg-amber-400 text-[#070B14] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Conflict Type Filter Strip */}
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(CATEGORY_SCALE) as ConflictCategory[]).map((key) => {
          const active = category === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setCategory(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors min-h-[36px] whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white text-[#070B14] border-white'
                  : 'bg-[#070B14]/60 text-slate-300 border-white/10 hover:border-white/25 hover:text-white'
              }`}
            >
              {CATEGORY_SCALE[key].label}
            </button>
          );
        })}
      </div>

      {/* 4-Column Summary Metric Strip (hairline separated, no nested card boxes) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 py-4 border-t border-b border-white/10">
        <div>
          <p className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            Predicted Conflicts
          </p>
          <p className="font-display text-3xl sm:text-4xl font-bold text-white tabular-nums leading-none">
            {summary.total.toLocaleString()}
          </p>
          <p className="text-xs text-slate-400 mt-1">Peak window: {summary.peakLabel}</p>
        </div>

        <div>
          <p className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
            <TrendingDown className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
            Critical Share (TTC &lt; 2s)
          </p>
          <p className="font-display text-3xl sm:text-4xl font-bold text-red-400 tabular-nums leading-none">
            {summary.criticalShare}%
          </p>
          <p className="text-xs text-slate-400 mt-1 tabular-nums">
            {summary.totalCritical.toLocaleString()} critical events
          </p>
        </div>

        <div>
          <p className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
            <Clock className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            Lowest Avg TTC
          </p>
          <p className="font-display text-3xl sm:text-4xl font-bold text-sky-300 tabular-nums leading-none">
            {summary.minTtc}s
          </p>
          <p className="text-xs text-slate-400 mt-1">Time-to-collision floor</p>
        </div>

        <div>
          <p className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            Alerts This Session
          </p>
          <p className="font-display text-3xl sm:text-4xl font-bold text-white tabular-nums leading-none">
            {sessionAlerts}
          </p>
          <p className="text-xs text-slate-400 mt-1 tabular-nums">
            Live GPS overspeed warnings
          </p>
        </div>
      </div>

      {/* Primary & Secondary Charts */}
      <div className={`grid gap-6 ${compact ? 'grid-cols-1' : 'lg:grid-cols-12'}`}>
        {/* Primary Conflict Frequency Trend AreaChart */}
        <div className={compact ? '' : 'lg:col-span-8'}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h4 className="text-sm font-semibold text-white">Conflict Frequency Over Time</h4>
            <div className="flex items-center gap-4 text-xs text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-red-500" />
                Critical
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
                Caution
              </span>
            </div>
          </div>
          <div className="w-full h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="criticalFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#EF4444" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#EF4444" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="cautionFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.07)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94A3B8', fontSize: 12 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#94A3B8', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<AnalyticsTooltip />} />
                <Area
                  type="monotone"
                  dataKey="caution"
                  name="Caution Conflicts"
                  stackId="1"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  fill="url(#cautionFill)"
                />
                <Area
                  type="monotone"
                  dataKey="critical"
                  name="Critical Conflicts"
                  stackId="1"
                  stroke="#EF4444"
                  strokeWidth={2}
                  fill="url(#criticalFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Secondary Chart: Average TTC Trend */}
        <div className={compact ? '' : 'lg:col-span-4'}>
          <div className="flex items-center justify-between gap-2 mb-3">
            <h4 className="text-sm font-semibold text-white">Avg TTC Margin (sec)</h4>
            <span className="text-xs text-sky-300">Higher is safer</span>
          </div>
          <div className="w-full h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.07)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 4.5]}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<AnalyticsTooltip />} />
                <Line
                  type="monotone"
                  dataKey="avgTtc"
                  name="Avg TTC"
                  stroke="#38BDF8"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#38BDF8', strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: '#F8FAFC', stroke: '#38BDF8', strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Conflict Type Distribution BarChart */}
      <div className="pt-4 border-t border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h4 className="text-sm font-semibold text-white">
            Conflict Breakdown by Scenario ({range === '24h' ? 'Past 24 Hours' : range === '7d' ? 'Past 7 Days' : 'Past 30 Days'})
          </h4>
          <span className="text-xs text-slate-400">Baseline study values</span>
        </div>
        <div className="w-full h-[180px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={breakdownData}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 20, bottom: 0 }}
            >
              <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={96}
                tick={{ fill: '#E2E8F0', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<AnalyticsTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <Bar dataKey="count" name="Events" radius={[0, 6, 6, 0]} barSize={20} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
