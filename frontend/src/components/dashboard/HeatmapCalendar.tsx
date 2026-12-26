import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { Activity } from '@/data/types';
import { runsByDay } from '@/lib/runArchive';
import { heatmapByDay } from '@/lib/stats';
import { DayRunsPicker } from './DayRunsPicker';
import { HeatmapDayCell } from './HeatmapDayCell';
import { nextRunDay } from './heatmapNav';
import {
  HEAT_AXIS_W,
  HEAT_GAP,
  monthLengths,
  pickHeatLayout,
  segmentBounds,
  segmentCols,
} from './heatmapLayout';
import type { HeatLayout } from './heatmapLayout';

// 年度热力日历 — GitHub 式格子。颜色深浅 = 当日跑步距离档位。
//
// 按容器宽度自适应:装得下就单行画完整年,装不下折成 2 段(上半年/下半年)
// 或 3 段,实在窄才缩小格子。任何视宽都不产生横向滚动 —— 早先这里挂
// overflow-x-auto 兜底,结果是年末月份被静默裁掉且没有滚动提示,
// 用户既看不到数据也不知道能滚。

// 实测前按视口估算可用宽度，边距与首页 main 的 px-6 / sm:px-10 / lg:px-16 对应
const estimateWidth = (): number => {
  const viewport = document.documentElement.clientWidth;
  if (viewport >= 1024) return viewport - 128;
  return viewport - (viewport >= 640 ? 80 : 48);
};

const WEEKDAY_LABELS = ['', '一', '', '三', '', '五', ''] as const;

// 生成该年所有日期的 YYYY-MM-DD(不可变,不依赖当前时间)
const daysOfYear = (year: number): string[] => {
  const out: string[] = [];
  monthLengths(year).forEach((len, m) => {
    for (let d = 1; d <= len; d++) {
      out.push(
        `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      );
    }
  });
  return out;
};

interface Props {
  activities: Activity[];
  year: number;
  // 数据锚点日 (YYYY-MM-DD)。此日之后的格子渲染为"未来"底色,
  // 与"当天跑了 0km"区分开 —— 否则年后半段全空会像渲染失败。
  throughDate?: string;
}

const HeatmapCalendar = ({ activities, year, throughDate }: Props) => {
  const byDay = heatmapByDay(activities, year);
  const dayRuns = runsByDay(activities, year);
  const runDays = [...dayRuns.keys()];
  const days = daysOfYear(year);
  const firstWeekday = new Date(`${year}-01-01T00:00:00`).getDay(); // 0=周日

  const hostRef = useRef<HTMLDivElement>(null);
  // 后退时滚动位置的恢复早于下面的实测。初值若总是单行，手机上页面会先矮一截，
  // 滚动就恢复不到原处
  const [layout, setLayout] = useState<HeatLayout>(() =>
    pickHeatLayout(estimateWidth(), year, firstWeekday)
  );

  // 方向键移动的当前格；没移动过时停在最近一次跑步
  const [cursor, setCursor] = useState<string | null>(null);
  const focusDay = cursor ?? runDays[runDays.length - 1];
  const [openDay, setOpenDay] = useState<string | null>(null);
  const pickerId = useId();

  const focusCell = (date: string) =>
    hostRef.current
      ?.querySelector<HTMLElement>(`[data-day="${date}"]`)
      ?.focus();

  const onGridKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    // 带修饰键的是浏览器快捷键，例如 Cmd+← 后退
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    const from = (e.target as HTMLElement).dataset.day;
    const to = from ? nextRunDay(runDays, from, e.key) : null;
    if (to === null) return;
    e.preventDefault(); // 方向键和 Home/End 不再滚动页面
    setCursor(to);
    focusCell(to);
  };

  // 绘制前量好宽度：切换年份会重新挂载，晚一步就会先闪一下单行布局
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const measure = (width: number) => {
      if (width <= 0) return;
      setLayout((prev) => {
        const next = pickHeatLayout(width, year, firstWeekday);
        // 同值时返回原对象,避免每次 resize 都触发重渲染
        return prev.segments === next.segments && prev.cell === next.cell
          ? prev
          : next;
      });
    };

    measure(host.clientWidth);
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) measure(e.contentRect.width);
    });
    ro.observe(host);
    return () => ro.disconnect();
  }, [year, firstWeekday]);

  if (days.length === 0) {
    return <p className="text-sm text-[var(--color-ink-3)]">该年无数据</p>;
  }

  const { segments, cell } = layout;
  const step = cell + HEAT_GAP;
  const bounds = segmentBounds(year, segments);

  return (
    // 无 overflow:装不下要靠上面的分段解决,不用滚动条掩盖
    <div
      ref={hostRef}
      role="group"
      aria-label={`${year} 年跑步热力图，用方向键切换跑步日`}
      onKeyDown={onGridKeyDown}
      className="flex w-full flex-col gap-3.5"
    >
      {Array.from({ length: segments }, (_, s) => {
        const from = bounds[s];
        const to = bounds[s + 1];
        const pad = (from + firstWeekday) % 7; // 段首前置空格
        const cols = segmentCols(from, to, firstWeekday);
        const slice = days.slice(from, to);

        // 该段内每月首日所在列,用于月份轴定位
        const months: { month: number; col: number }[] = [];
        slice.forEach((date, i) => {
          if (date.endsWith('-01')) {
            months.push({
              month: Number(date.slice(5, 7)),
              col: Math.floor((i + pad) / 7),
            });
          }
        });

        return (
          <div key={from} className="flex flex-col gap-1">
            {/* 月份轴 — 绝对定位到每月首日所在列,避免与格子网格耦合 */}
            <div
              className="relative h-4 font-mono text-[10.5px] text-[var(--color-ink-3)]"
              style={{ marginLeft: HEAT_AXIS_W, width: cols * step }}
              aria-hidden="true"
            >
              {months.map(({ month, col }) => (
                <span
                  key={month}
                  className="tnum absolute top-0"
                  style={{ left: col * step }}
                >
                  {month}月
                </span>
              ))}
            </div>

            <div className="flex gap-1">
              {/* 星期轴 — 只标一/三/五,避免 7 行全标喧宾夺主 */}
              <div
                className="grid font-mono text-[10.5px] leading-none text-[var(--color-ink-3)]"
                style={{
                  gridTemplateRows: `repeat(7, ${cell}px)`,
                  rowGap: HEAT_GAP,
                }}
                aria-hidden="true"
              >
                {WEEKDAY_LABELS.map((label, i) => (
                  <span key={i} className="flex items-center">
                    {label}
                  </span>
                ))}
              </div>

              <div
                className="inline-grid grid-flow-col"
                style={{
                  gridTemplateRows: `repeat(7, ${cell}px)`,
                  gap: HEAT_GAP,
                }}
              >
                {/* 段首空占位,保证星期对齐 */}
                {Array.from({ length: pad }, (_, i) => (
                  <div
                    key={`pad-${i}`}
                    style={{ height: cell, width: cell }}
                    aria-hidden="true"
                  />
                ))}
                {slice.map((date) => (
                  <HeatmapDayCell
                    key={date}
                    date={date}
                    size={cell}
                    isFuture={throughDate ? date > throughDate : false}
                    day={byDay.get(date)}
                    runs={dayRuns.get(date) ?? []}
                    focusable={date === focusDay}
                    pickerId={pickerId}
                    expanded={date === openDay}
                    onToggle={(d) => {
                      setCursor(d);
                      setOpenDay((prev) => (prev === d ? null : d));
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        );
      })}
      {openDay && (
        <DayRunsPicker
          id={pickerId}
          date={openDay}
          runs={dayRuns.get(openDay) ?? []}
          onClose={() => {
            setOpenDay(null);
            focusCell(openDay);
          }}
        />
      )}
    </div>
  );
};

export default HeatmapCalendar;
