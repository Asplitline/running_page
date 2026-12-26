import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { kmAt, type LifetimeClimb } from '@/lib/lifetimeClimb';
import { formatKm } from '@/lib/format';
import { pickMilestones, yearLabels } from './climbLabels';

// 生涯累计线 + 逐月跑量，共用一条时间轴。
// 自己画 SVG：Recharts 的柱图只能按格子排，没法和按天走的累计线对齐。

interface Props {
  climb: LifetimeClimb;
}

const FALLBACK_WIDTH = 960; // 量到真实宽度前用
const NARROW = 560;
const PAD = { left: 2, right: 12 };
const BAR_GAP = 3;
const MAX_BAR = 20;
const LABEL_H = 40; // 底部年份标签
const PEAK_HALF_W = 14; // 峰值数字的一半宽，贴左边时不被切
const READOUT_W = 260; // 选中月份的那行读数

const layoutOf = (width: number) => {
  const narrow = width < NARROW;
  // 线的上方要留出末端标签；柱区上方要留出峰值数字
  const climbTop = 28;
  const climbBottom = narrow ? 210 : 320;
  const barTop = climbBottom + 36;
  const barBottom = barTop + (narrow ? 48 : 64);
  return {
    narrow,
    climbTop,
    climbBottom,
    barTop,
    barBottom,
    height: barBottom + LABEL_H,
  };
};

const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(FALLBACK_WIDTH);
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    const measure = (w: number) => w > 0 && setWidth(w);
    measure(host.clientWidth);
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) measure(e.contentRect.width);
    });
    ro.observe(host);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
};

export const LifetimeClimbChart = ({ climb }: Props) => {
  const { ref, width } = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const { span, points, months, years, milestones } = climb;
  const box = layoutOf(width);
  const { narrow, climbTop, climbBottom, barTop, barBottom } = box;

  const totalKm = points[points.length - 1].km;
  const peak = months.reduce((a, b) => (b.km > a.km ? b : a));
  const x = (day: number) =>
    PAD.left + (day / span) * (width - PAD.left - PAD.right);
  const y = (km: number) =>
    climbBottom - (totalKm > 0 ? km / totalKm : 0) * (climbBottom - climbTop);
  const barY = (km: number) =>
    barBottom - (peak.km > 0 ? km / peak.km : 0) * (barBottom - barTop);

  // 没跑的日子是平的，跑步当天抬升，所以画成台阶
  const line =
    `M${x(0)} ${y(0)}` +
    points
      .map((p) => `H${x(p.day).toFixed(1)}V${y(p.km).toFixed(1)}`)
      .join('') +
    `H${x(span).toFixed(1)}`;
  const area = `${line}V${climbBottom}H${x(0)}Z`;

  const current = active === null ? null : months[active];

  // 手机上点一下只有 pointerdown，没有 pointermove
  const selectAt = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const hit = months.findIndex((m) => px < x(m.endDay));
    setActive(hit === -1 ? months.length - 1 : hit);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return; // 浏览器的前进后退
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === 'Escape') setActive(null);
    if (!step) return;
    e.preventDefault();
    setActive((prev) =>
      Math.min(Math.max((prev ?? months.length) + step, 0), months.length - 1)
    );
  };

  const middle = current ? x((current.startDay + current.endDay) / 2) : 0;
  const currentY = y(current?.totalKm ?? 0);
  const readoutWidth = Math.min(READOUT_W, width);
  const readoutLeft = Math.min(
    Math.max(middle - readoutWidth / 2, 0),
    width - readoutWidth
  );

  const yearText = (km: number) => `${formatKm(Math.round(km))} km`;
  const yearTitle = (year: number) =>
    year === years[years.length - 1].year && !narrow
      ? `${year} 至今`
      : `${year}`;
  const yearAt = yearLabels(
    years.map((yr) => ({
      year: yr.year,
      x: yr.startDay > 0 ? x(yr.startDay) : 0,
      lines: [yearTitle(yr.year), yearText(yr.km)],
    })),
    width
  );
  const dots = pickMilestones(
    milestones.map((m) => ({ ...m, x: x(m.day), y: y(m.km) })),
    // 标签离点 10px；宽屏多一行日期，比公里数长
    (m) => (narrow ? formatKm(m.km).length * 8 + 10 : 84),
    narrow ? 16 : 30
  );
  // 峰值在最前面几个月时，标题让到它右边
  const peakX = Math.max(x((peak.startDay + peak.endDay) / 2), PEAK_HALF_W);
  const captionX = peakX < 90 ? peakX + 24 : x(0);

  return (
    <div
      ref={ref}
      className="relative rounded-[var(--radius-sm)]"
      role="group"
      tabIndex={0}
      aria-label={`累计 ${formatKm(Math.round(totalKm))} 公里的增长过程，用左右方向键逐月查看`}
      onKeyDown={onKeyDown}
      onBlur={() => setActive(null)}
    >
      <svg
        width={width}
        height={box.height}
        aria-hidden
        className="tnum block font-mono text-[11px]"
        // 横着划用来选月份，竖着划仍然滚动页面
        style={{ touchAction: 'pan-y' }}
        onPointerDown={selectAt}
        onPointerMove={selectAt}
        // 手指抬起也算离开，读数要留着看
        onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
      >
        {/* 年份分界从线往下画，不伸进上方的标题区 */}
        {years.map((yr, i) => {
          const label = yearAt.get(yr.year);
          return (
            <g key={yr.year} textAnchor={label?.anchor}>
              {i > 0 && (
                <line
                  x1={x(yr.startDay)}
                  x2={x(yr.startDay)}
                  y1={y(kmAt(points, yr.startDay))}
                  // 标签靠右对齐时会跨过这条线，线就停在柱子底部
                  y2={barBottom + (label?.anchor === 'start' ? LABEL_H : 0)}
                  stroke="var(--color-line)"
                />
              )}
              {label && (
                <>
                  <text
                    x={label.x}
                    y={barBottom + 18}
                    fill="var(--color-ink-3)"
                  >
                    {yearTitle(yr.year)}
                  </text>
                  <text
                    x={label.x}
                    y={barBottom + 35}
                    fill="var(--color-ink)"
                    className="text-[13px] font-semibold"
                  >
                    {yearText(yr.km)}
                  </text>
                </>
              )}
            </g>
          );
        })}

        <path d={area} fill="var(--color-accent)" fillOpacity={0.1} />
        <line
          x1={x(0)}
          x2={x(span)}
          y1={climbBottom}
          y2={climbBottom}
          stroke="var(--color-line)"
        />
        <path
          d={line}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />

        {dots.map((m) => (
          <g key={m.km}>
            <circle
              cx={m.x}
              cy={m.y}
              r={4.5}
              fill="var(--color-card)"
              stroke="var(--color-accent)"
              strokeWidth={2}
            />
            <text
              x={m.x - 10}
              y={m.y - (narrow ? 4 : 16)}
              textAnchor="end"
              fill="var(--color-ink)"
              className="text-[13px] font-semibold"
            >
              {formatKm(m.km)}
            </text>
            {!narrow && (
              <text
                x={m.x - 10}
                y={m.y - 1}
                textAnchor="end"
                fill="var(--color-ink-3)"
              >
                {m.date}
              </text>
            )}
          </g>
        ))}
        <circle
          cx={x(span)}
          cy={y(totalKm)}
          r={5}
          fill="var(--color-accent)"
          stroke="var(--color-card)"
          strokeWidth={2}
        />

        {/* 选中月份时这一行让给读数 */}
        {!current && (
          <text x={captionX} y={barTop - 14} fill="var(--color-ink-3)">
            每月跑量
          </text>
        )}
        {months.map((m, i) => {
          const slot = x(m.endDay) - x(m.startDay);
          const barWidth = Math.min(Math.max(slot - BAR_GAP, 1), MAX_BAR);
          return (
            <rect
              key={m.month}
              x={x(m.startDay) + (slot - barWidth) / 2}
              y={barY(m.km)}
              width={barWidth}
              height={barBottom - barY(m.km)}
              rx={2}
              fill={
                i === active ? 'var(--color-accent)' : 'var(--color-climb-bar)'
              }
            />
          );
        })}
        <line
          x1={x(0)}
          x2={x(span)}
          y1={barBottom}
          y2={barBottom}
          stroke="var(--color-line)"
        />
        {!current && (
          <text
            x={peakX}
            y={barTop - 6}
            textAnchor="middle"
            fill="var(--color-ink)"
            className="font-semibold"
          >
            {Math.round(peak.km)}
          </text>
        )}

        {current && (
          <line
            x1={middle}
            x2={middle}
            y1={currentY}
            y2={climbBottom}
            stroke="var(--color-ink-3)"
            pointerEvents="none"
          />
        )}
      </svg>

      {/* 读数放在线和柱之间的空行里，跟着选中的月份走；浮动框总会盖住线 */}
      <p
        aria-live="polite"
        className="tnum pointer-events-none absolute flex justify-between bg-[var(--color-card)] font-mono text-xs text-[var(--color-ink-2)]"
        style={{ left: readoutLeft, top: climbBottom + 9, width: readoutWidth }}
      >
        {current && (
          <>
            <span>{current.month}</span>
            <span>当月 {formatKm(current.km)} km</span>
            <span>累计 {formatKm(current.totalKm)} km</span>
          </>
        )}
      </p>
      {/* 图对读屏隐藏，关键数字在这里念 */}
      <ul className="sr-only">
        {years.map((yr) => (
          <li key={yr.year}>
            {yr.year} 年跑了 {yearText(yr.km)}
          </li>
        ))}
        {milestones.map((m) => (
          <li key={m.km}>
            {m.date} 累计满 {formatKm(m.km)} 公里
          </li>
        ))}
      </ul>
    </div>
  );
};
