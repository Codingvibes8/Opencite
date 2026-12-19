'use client';

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface TrendPoint {
  label: string;
  value: number;
}

function TrendTooltip({
  active,
  payload,
  label,
  name,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ value?: string | number }>;
  label?: string | number;
  name: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const raw = payload[0]?.value;
  const value = typeof raw === 'number' ? raw : Number(raw ?? 0);
  return (
    <div className="rounded-xl border border-line-strong bg-surface/95 px-3 py-2 shadow-[0_18px_40px_-22px_rgba(25,24,21,0.5)]">
      <p className="font-mono text-[10px] uppercase tracking-[0.13em] text-ink-3">{label}</p>
      <p className="mt-1 text-[12.5px] font-medium text-ink">
        {name}{' '}
        <span className="ml-1 font-mono tabular-nums text-accent-deep">{value.toFixed(1)}%</span>
      </p>
    </div>
  );
}

export function ReportTrendChart({
  data,
  name,
  color = '#e2512a',
}: {
  data: TrendPoint[];
  name: string;
  color?: string;
}) {
  const hasData = data.some((point) => point.value > 0);

  if (!hasData) {
    return (
      <div className="flex h-[190px] items-center justify-center rounded-xl border border-dashed border-line-strong bg-paper/50 px-4 text-center text-[12.5px] text-ink-3">
        No mentions captured in this reporting window.
      </div>
    );
  }

  return (
    <div className="h-[190px] w-full" aria-label={`14-day share of voice trend for ${name}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 6, bottom: 0, left: -18 }}>
          <defs>
            <linearGradient id="reportTrendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#e3dfd5" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 10.5, fill: '#8c887c' }}
            tickMargin={8}
            minTickGap={24}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 10.5, fill: '#8c887c' }}
            tickFormatter={(value: number) => `${Math.round(value)}%`}
            width={44}
            domain={[0, (dataMax: number) => Math.min(100, Math.max(20, Math.ceil((dataMax + 6) / 10) * 10))]}
          />
          <Tooltip
            cursor={{ stroke: '#cec8ba', strokeWidth: 1, strokeDasharray: '3 3' }}
            content={(props) => (
              <TrendTooltip
                active={Boolean(props.active)}
                payload={props.payload as unknown as ReadonlyArray<{ value?: string | number }> | undefined}
                label={typeof props.label === 'string' || typeof props.label === 'number' ? props.label : undefined}
                name={name}
              />
            )}
          />
          <Area
            type="monotone"
            dataKey="value"
            name={name}
            stroke={color}
            strokeWidth={2.4}
            fill="url(#reportTrendFill)"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: '#fbfaf7' }}
            isAnimationActive
            animationDuration={700}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
