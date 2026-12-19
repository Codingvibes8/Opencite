'use client';

import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/cn';
import type { SovPoint } from '@/lib/metrics';

export interface ChartBrand {
  name: string;
  isPrimary: boolean;
  color: string;
}

interface TooltipRow {
  dataKey?: string | number;
  value?: string | number;
}

function SovTooltip({
  active,
  payload,
  label,
  brands,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipRow>;
  label?: string | number;
  brands: ChartBrand[];
}) {
  if (!active || !payload || payload.length === 0) return null;

  const rows = brands
    .map((brand) => {
      const item = payload.find((entry) => entry.dataKey === brand.name);
      return { ...brand, value: typeof item?.value === 'number' ? item.value : Number(item?.value ?? 0) };
    })
    .sort((a, b) => b.value - a.value);

  return (
    <div className="min-w-[200px] rounded-xl border border-line-strong bg-surface/95 px-3.5 py-3 shadow-[0_20px_44px_-20px_rgba(25,24,21,0.5)] backdrop-blur-sm">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-3">{label}</p>
      <ul className="mt-2 space-y-1.5">
        {rows.map((row) => (
          <li key={row.name} className="flex items-center gap-2 text-[12px]">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: row.color }}
              aria-hidden
            />
            <span className={cn('truncate', row.isPrimary ? 'font-semibold text-ink' : 'text-ink-2')}>
              {row.name}
            </span>
            <span className="ml-auto pl-4 font-mono text-[11.5px] tabular-nums text-ink">
              {row.value.toFixed(1)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ShareOfVoiceChart({
  data,
  brands,
}: {
  data: SovPoint[];
  brands: ChartBrand[];
}) {
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());

  const toggle = (name: string) => {
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const visibleCount = brands.length - hidden.size;
  const hasAnyMentions = useMemo(
    () => data.some((point) => Number(point.totalMentions ?? 0) > 0),
    [data],
  );

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {brands.map((brand) => {
          const isHidden = hidden.has(brand.name);
          return (
            <button
              key={brand.name}
              type="button"
              onClick={() => toggle(brand.name)}
              aria-pressed={!isHidden}
              disabled={!isHidden && visibleCount <= 1}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition duration-150 disabled:cursor-not-allowed disabled:opacity-50',
                isHidden
                  ? 'border-line bg-transparent text-ink-3 line-through decoration-ink-3/60'
                  : 'border-line-strong bg-white text-ink shadow-[0_1px_0_rgba(25,24,21,0.04)] hover:border-ink-3',
              )}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: brand.color, opacity: isHidden ? 0.35 : 1 }}
                aria-hidden
              />
              {brand.name}
              {brand.isPrimary ? <span className="text-accent-deep">· you</span> : null}
            </button>
          );
        })}
      </div>

      <div className="relative mt-4 h-[300px] w-full">
        {hasAnyMentions ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -14 }}>
              <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#e3dfd5" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: '#8c887c' }}
                tickMargin={10}
                minTickGap={22}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: '#8c887c' }}
                tickFormatter={(value: number) => `${Math.round(value)}%`}
                width={46}
                domain={[0, (dataMax: number) => Math.min(100, Math.max(20, Math.ceil((dataMax + 4) / 10) * 10))]}
              />
              <Tooltip
                cursor={{ stroke: '#cec8ba', strokeWidth: 1, strokeDasharray: '3 3' }}
                content={(props) => (
                  <SovTooltip
                    active={Boolean(props.active)}
                    payload={props.payload as unknown as ReadonlyArray<TooltipRow> | undefined}
                    label={typeof props.label === 'string' || typeof props.label === 'number' ? props.label : undefined}
                    brands={brands}
                  />
                )}
              />
              {brands.map((brand) =>
                hidden.has(brand.name) ? null : (
                  <Line
                    key={brand.name}
                    type="monotone"
                    dataKey={brand.name}
                    name={brand.name}
                    stroke={brand.color}
                    strokeWidth={brand.isPrimary ? 2.8 : 1.8}
                    strokeOpacity={brand.isPrimary ? 1 : 0.85}
                    dot={false}
                    activeDot={{ r: 4.5, strokeWidth: 2, stroke: '#fbfaf7' }}
                    isAnimationActive
                    animationDuration={700}
                  />
                ),
              )}
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-line-strong bg-paper/50 text-[13px] text-ink-3">
            No answers captured in this window yet.
          </div>
        )}
      </div>

      <p className="mt-2 text-[11.5px] text-ink-3">
        Daily share of all tracked brand mentions. Click a brand to hide or show its line.
      </p>
    </div>
  );
}
