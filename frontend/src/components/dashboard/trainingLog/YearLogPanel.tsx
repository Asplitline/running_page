import type { YearLog, LifetimeLog } from '@/lib/trainingLog';
import { MultiYearTrend } from '@/components/charts/MultiYearTrend';
import { YearCardChronicle } from './YearCardChronicle';

// 年视图 — 顶部一张多年叠加折线承担同期对比(当年 vs 往年),
// 下方按年用编年体讲这一年:一段规则生成的叙事 + 周脉冲 + 指标 + PB。
// 生涯累计不在此重复展示(那是「总」Tab 的内容)。
//
// 卡内不再画月度柱图:那份逐月数据顶部折线已经画过,叙事句子也点过峰值月,
// 同一件事画三遍。周脉冲改答另一个问题 —— 全年的训练连续性与断档。

interface Props {
  years: YearLog[];
  lifetime: LifetimeLog;
}

export const YearLogPanel = ({ years, lifetime }: Props) => {
  if (!years.length) {
    return <p className="text-sm text-[var(--color-ink-3)]">暂无数据</p>;
  }

  const ordered = [...years].reverse(); // 最新年在前
  const lifetimeBestSeconds = new Map(
    lifetime.personalRecords.map((pb) => [pb.key, pb.seconds])
  );

  return (
    <div className="flex flex-col gap-4">
      {/* 同期对比图 — 一张图看完所有年份的逐月走势 */}
      <div className="rounded-[var(--radius-card)] border border-[var(--color-line)] bg-[var(--color-card)] p-4 sm:p-5">
        <h2 className="eyebrow mb-4">逐月里程 · 同期对比</h2>
        <div className="hidden sm:block">
          <MultiYearTrend years={years} height={260} />
        </div>
        <div className="sm:hidden">
          <MultiYearTrend years={years} height={200} compact />
        </div>
        <p className="mt-2 font-mono text-[11px] text-[var(--color-ink-3)]">
          橙线是最新一年，灰实线是上一年，虚线是更早的年份。同一个月上下比较，就是同期增减。
        </p>
      </div>

      {ordered.map((y) => (
        <YearCardChronicle
          key={y.year}
          year={y}
          lifetimeBestSeconds={lifetimeBestSeconds}
        />
      ))}
    </div>
  );
};
