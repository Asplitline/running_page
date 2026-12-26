import { useMemo } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { axisProps, chartColors, ChartEmpty, ChartTooltipBox } from './theme';
import type { ChartTooltipProps } from './theme';

// 多年月度里程叠加折线 — 年视图的同期对比图。
// 每年一条线共用 1~12 月的 X 轴:当年橙色粗线、去年深灰实线、更早年份虚线,
// 免去"上下滚动比较两张独立柱图"。

interface Props {
  // 已按年份升序;每项是该年 12 个月的里程
  years: {
    year: number;
    monthlyChartValues: { month: number; km: number }[];
  }[];
  height?: number;
  // 移动端只标 1/4/7/10 月,避免 12 个刻度挤成一团
  compact?: boolean;
}

const MONTH_TICKS_COMPACT = [1, 4, 7, 10];

export const MultiYearTrend = ({
  years,
  height = 240,
  compact = false,
}: Props) => {
  const c = useMemo(chartColors, []);
  const axis = axisProps(c);

  // 12 行,每行含各年该月里程:{ month: 1, "2024": 30, "2025": 45, ... }
  const data = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const month = i + 1;
        const row: Record<string, number> = { month };
        for (const y of years) {
          const hit = y.monthlyChartValues.find((m) => m.month === month);
          row[String(y.year)] = hit?.km ?? 0;
        }
        return row;
      }),
    [years]
  );

  if (!years.length) return <ChartEmpty />;

  // 每年的画法只在这里定，图例、折线、提示框共用，才分得清哪条是哪年
  const lineStyle = (year: number) => {
    const age = years.length - 1 - years.findIndex((y) => y.year === year);
    if (age === 0) return { stroke: c.accent, strokeWidth: 2.5 };
    if (age === 1) return { stroke: c.ink3, strokeWidth: 1.75 };
    return {
      stroke: c.ink3,
      strokeWidth: 1.25,
      strokeDasharray: '3 3',
      strokeOpacity: 0.75,
    };
  };
  const latestYear = years[years.length - 1].year;

  const renderTooltip = ({ active, payload, label }: ChartTooltipProps) => {
    if (!active || !payload?.length) return null;
    return (
      <ChartTooltipBox>
        <span className="mb-1 block text-[var(--color-ink-3)]">{label} 月</span>
        {payload.map((p) => {
          const isLatest = String(p.name) === String(latestYear);
          const style = lineStyle(Number(p.name));
          return (
            <span
              key={String(p.name)}
              className="flex items-center gap-2 leading-5"
            >
              {/* 色块对应折线颜色,tooltip 里也能一眼分清哪年 */}
              <span
                aria-hidden
                className="w-4 shrink-0"
                style={{
                  borderTop: `2px ${style.strokeDasharray ? 'dashed' : 'solid'} ${style.stroke}`,
                }}
              />
              <span className={isLatest ? '' : 'text-[var(--color-ink-3)]'}>
                {String(p.name)}
              </span>
              <span
                className={`ml-auto ${isLatest ? 'font-semibold' : 'text-[var(--color-ink-3)]'}`}
              >
                {p.value}km
              </span>
            </span>
          );
        })}
      </ChartTooltipBox>
    );
  };

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -4 }}>
        <CartesianGrid vertical={false} stroke={c.line} strokeDasharray="2 4" />
        <XAxis
          dataKey="month"
          {...axis}
          ticks={compact ? MONTH_TICKS_COMPACT : undefined}
          tickFormatter={(m: number) => `${m}月`}
        />
        <YAxis {...axis} width={44} interval={0} />
        <Tooltip content={renderTooltip} cursor={{ stroke: c.line }} />
        <Legend
          verticalAlign="top"
          height={28}
          iconType="plainline"
          wrapperStyle={{ fontFamily: c.mono, fontSize: 11, color: c.ink3 }}
          formatter={(name) => <span style={{ color: c.ink3 }}>{name}</span>}
        />
        {years.map((y) => {
          const isLatest = y.year === latestYear;
          return (
            <Line
              key={y.year}
              type="monotone"
              dataKey={String(y.year)}
              {...lineStyle(y.year)}
              dot={false}
              activeDot={isLatest ? { r: 4 } : { r: 3 }}
            />
          );
        })}
      </LineChart>
    </ResponsiveContainer>
  );
};
