import { heatLevel } from '@/lib/stats';
import { Tooltip } from '@/components/ui/Tooltip';
import { HEAT_LEVEL_BG } from '@/components/dashboard/heatPalette';

// 全年周脉冲 — 一格一个自然周(全年 53 或 54 格),按周里程着色。
// 与月度柱图的区别:柱图按月聚合会把"连跑 3 周 + 停 1 周"抹平成一个月均值,
// 这条保留周级颗粒,断档(空白格)与连续段(连片深色)直接可见。
// 也就是叙事句子里"29 周里有跑动"那句话的图形证据。

// 周里程分档比单日宽:按周量级换算(单日阈值 ×4 近似一周训练量)
const weekLevel = (km: number): 0 | 1 | 2 | 3 | 4 | 5 => heatLevel(km / 4);

interface Props {
  weeks: number[]; // 下标 0 = 含 1 月 1 日的那周
  throughWeek: number; // 数据到第几周为止(从 1 起),之后的格子画成「未来」
}

const QUARTER_START_WEEK = [1, 14, 27, 40];
const QUARTER_LABEL = ['Q1', 'Q2', 'Q3', 'Q4'];

export const WeekPulseStrip = ({ weeks, throughWeek }: Props) => (
  <div>
    <div className="flex gap-[2px]">
      {weeks.map((km, i) => (
        <Tooltip
          key={i}
          content={
            <span className="tnum font-mono text-xs">
              第 {i + 1} 周 ·{' '}
              {i >= throughWeek ? '未来' : km > 0 ? `${km}km` : '无跑动'}
            </span>
          }
        >
          <div
            className="h-6 flex-1 rounded-[1px]"
            style={{
              background:
                i >= throughWeek
                  ? 'var(--color-heat-future)'
                  : HEAT_LEVEL_BG[weekLevel(km)],
              outline:
                i >= throughWeek ? '1px dashed var(--color-line)' : undefined,
              outlineOffset: i >= throughWeek ? -1 : undefined,
            }}
          />
        </Tooltip>
      ))}
    </div>

    {/* 季度刻度,让"上半年 / 下半年"能定位 */}
    <div className="relative mt-1 h-4">
      {QUARTER_START_WEEK.map((w, i) => (
        <span
          key={w}
          className="absolute font-mono text-[10.5px] text-[var(--color-ink-3)]"
          style={{ left: `${((w - 1) / weeks.length) * 100}%` }}
        >
          {QUARTER_LABEL[i]}
        </span>
      ))}
    </div>
  </div>
);
