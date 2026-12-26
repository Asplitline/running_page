import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SplitHeartRate, SplitPace } from '@/data/types';
import type { HrZone } from '@/design/tokens';
import { formatPace } from '@/lib/format';
import { paceChartDomain, paceTicks } from '@/lib/chartScale';
import { axisProps, chartColors, ChartEmpty, ChartTooltipBox } from './theme';
import type { ChartTooltipProps } from './theme';

// 逐公里配速柱。
//
// 柱高 = 慢端 − 该公里配速，所以柱越高 = 跑得越快；轴刻度再换算回配速。
// 不能靠 Y 轴倒序实现：Recharts 的柱从快端 (顶部) 挂下来，慢的反而更长。
// 传入 resolveZone 时柱按该公里心率所属分区着色，一根柱同时回答"多快"和"多累"。

const NEUTRAL = '#94a099';

interface Row extends SplitPace {
  hr: number | null;
  capped: boolean; // 超出量程 (含暂停的离群段)，只画最矮的一截
  // 实际画柱用的高度。Recharts 会自动扩 Y 轴去容纳超出 domain 的数据点，
  // 光设 domain 挡不住离群段 (实测单段 44897 秒会把其余 25 根柱压成一条线)，
  // 必须把值本身钳住；真实值只在 tooltip 里给。
  plotted: number;
}

interface Props {
  splits: SplitPace[];
  avgPace: number | null; // 全程配速 (秒/km)，与页头显示的是同一个数
  splitHeartRates?: SplitHeartRate[] | null;
  resolveZone?: (hr: number) => HrZone | null;
}

export const SplitPaceChart = ({
  splits,
  avgPace,
  splitHeartRates,
  resolveZone,
}: Props) => {
  const c = useMemo(chartColors, []);
  const axis = axisProps(c);

  if (!splits?.length) return <ChartEmpty text="无分段数据" />;

  const scale = paceChartDomain(
    splits.map((s) => s.pace_seconds),
    avgPace
  );
  if (!scale) return <ChartEmpty text="无分段数据" />;
  const [slow, fast] = scale.domain;

  // 心率按 km 关联 (两个数组长度可能不一致，以配速为主序)
  const hrByKm = new Map((splitHeartRates ?? []).map((h) => [h.km, h.avg_hr]));
  const rows: Row[] = splits.map((s) => ({
    ...s,
    hr: hrByKm.get(s.km) ?? null,
    capped: s.pace_seconds > scale.cap,
    plotted: Math.max(slow - s.pace_seconds, 0),
  }));

  const barColor = (r: Row): string => {
    if (!resolveZone || r.hr == null) return c.route;
    return resolveZone(r.hr)?.color ?? NEUTRAL;
  };

  // 段数多时抽稀 X 轴标签，避免重叠 (实测有 96 段的间歇跑)
  const tickInterval = Math.max(0, Math.ceil(splits.length / 10) - 1);

  const renderTooltip = ({ active, payload }: ChartTooltipProps) => {
    if (!active || !payload?.length) return null;
    const r = payload[0].payload as Row;
    const z = resolveZone && r.hr != null ? resolveZone(r.hr) : null;
    return (
      <ChartTooltipBox>
        {r.km}km · {formatPace(r.pace_seconds)}/km
        {r.hr != null && ` · ${r.hr}bpm`}
        {z && ` · Z${z.zone} ${z.label}`}
        {r.capped && ' · 含暂停'}
      </ChartTooltipBox>
    );
  };

  return (
    <div>
      <ResponsiveContainer width="100%" height={170}>
        {/* right 留 56px 给均速参考线标签，否则被裁掉 */}
        <BarChart
          data={rows}
          margin={{ top: 8, right: 56, bottom: 0, left: 0 }}
        >
          <CartesianGrid
            vertical={false}
            stroke={c.line}
            strokeDasharray="2 4"
          />
          <XAxis dataKey="km" interval={tickInterval} {...axis} />
          <YAxis
            domain={[0, slow - fast]}
            ticks={paceTicks(scale.domain).map((pace) => slow - pace)}
            allowDataOverflow
            interval={0}
            width={46}
            tickFormatter={(v: number) => formatPace(slow - v)}
            {...axis}
          />
          <Tooltip
            content={renderTooltip}
            cursor={{ fill: c.card2, opacity: 0.6 }}
          />
          {avgPace !== null && (
            <ReferenceLine
              y={slow - avgPace}
              stroke={c.ink3}
              strokeDasharray="4 4"
              label={{
                value: `均 ${formatPace(avgPace)}`,
                position: 'right',
                fill: c.ink3,
                fontSize: 11,
                fontFamily: c.mono,
              }}
            />
          )}
          <Bar
            dataKey="plotted"
            radius={[3, 3, 0, 0]}
            maxBarSize={48}
            minPointSize={3}
          >
            {rows.map((r) => (
              <Cell
                key={r.km}
                fill={barColor(r)}
                fillOpacity={r.capped ? 0.35 : 1}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <p className="mt-2 font-mono text-[10.5px] text-[var(--color-ink-3)]">
        柱越高 = 跑得越快
        {resolveZone && ' · 颜色 = 该公里心率所属分区'}
      </p>
    </div>
  );
};
