import { heatLevel } from '@/lib/stats';
import { Tooltip } from '@/components/ui/Tooltip';
import { HEAT_LEVEL_BG } from '@/components/dashboard/heatPalette';

// 月度日历热力网格 — 7 列(周一~周日) × N 行。
// 月视图的重点是「训练节奏」:哪几天跑了、连了几天、断了多久。
// 柱状图把空白日画成空气,日历把它画成休息日 —— 后者才是这个视图要回答的问题。

// 数字压在各档底色上的文字色,每档都 >=4.5:1
const LEVEL_INK = [
  'var(--color-ink-2)',
  'var(--color-ink)',
  'var(--color-ink)',
  'var(--color-ink)',
  'var(--color-heat-4-ink)',
  'var(--color-heat-5-ink)',
] as const;

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日'] as const;

interface Props {
  days: { day: number; km: number }[];
  // 当月 1 号是周几(0=周一 ... 6=周日),决定首格缩进
  firstWeekday: number;
  throughDay: number; // 数据到几号为止,之后的格子画成「未来」而不是「休息」
  month: string; // "2026-08",用于 tooltip 日期文案
}

export const MonthHeatGrid = ({
  days,
  firstWeekday,
  throughDay,
  month,
}: Props) => (
  <div>
    {/* 单格上限 44px(触控尺寸):7 列 + 6 个 gap;
        不设上限时 aspect-square 会让格子随列宽无限放大 */}
    <div
      className="mx-auto grid grid-cols-7 gap-1"
      style={{ maxWidth: 'calc(7 * 44px + 6 * 4px)' }}
    >
      {WEEKDAY_LABELS.map((w) => (
        <div
          key={w}
          className="pb-1 text-center font-mono text-[10.5px] text-[var(--color-ink-3)]"
        >
          {w}
        </div>
      ))}

      {/* 月初空格:让 1 号落在正确的星期列 */}
      {Array.from({ length: firstWeekday }, (_, i) => (
        <div key={`pad-${i}`} aria-hidden />
      ))}

      {days.map((d) => {
        const level = heatLevel(d.km);
        const isFuture = d.day > throughDay;
        const state = isFuture ? '未来' : d.km > 0 ? `${d.km}km` : '休息';
        const label = `${month}-${String(d.day).padStart(2, '0')} · ${state}`;
        return (
          <Tooltip key={d.day} content={label}>
            <div
              className="flex aspect-square items-center justify-center rounded-[var(--radius-xs)] font-mono text-[10.5px] tabular-nums"
              style={{
                background: isFuture
                  ? 'var(--color-heat-future)'
                  : HEAT_LEVEL_BG[level],
                color: isFuture ? 'var(--color-ink-2)' : LEVEL_INK[level],
                outline: isFuture ? '1px dashed var(--color-line)' : undefined,
                outlineOffset: isFuture ? -1 : undefined,
              }}
            >
              {d.day}
            </div>
          </Tooltip>
        );
      })}
    </div>
  </div>
);
