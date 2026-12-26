import { formatPace } from '@/lib/format';

// 首页最近一次的每公里配速：横线是平均配速，快的往上、慢的往下。
// 段数少时每公里都标配速；跑得长时只标最快和最慢，避免挤在一起。

interface Props {
  splits: number[]; // 每公里秒数，至少一段
  average: number; // 全程平均配速 (秒/km)
}

const LABEL_ALL_UP_TO = 8;
const LABEL_ALL_UP_TO_SLOW = 6; // 10 分以上多一位数字
const SLOW_SEC = 600;
const MIN_SCALE_SEC = 15; // 差别很小时不把几秒钟放大成满格
const BAR_AREA = 60; // 最长的柱子占半边高度的百分比，剩下的留给数字

// 整次配速含停顿和不足一公里的尾巴，偶尔会落在所有公里之外，
// 那时柱子全朝一边，改用各公里自己的平均。
const referenceOf = (splits: number[], average: number) => {
  const overall = Math.round(average);
  if (overall >= Math.min(...splits) && overall <= Math.max(...splits))
    return { mean: overall, label: '平均' };
  const sum = splits.reduce((s, n) => s + n, 0);
  return { mean: Math.round(sum / splits.length), label: '这几公里的平均' };
};

const summaryText = (splits: number[], average: number): string => {
  const fastest = Math.min(...splits);
  if (fastest === Math.max(...splits))
    return `每公里都是 ${formatPace(fastest)}`;
  const gain = average - fastest;
  const compare = gain > 0 ? `，比平均快 ${gain} 秒` : '';
  return `第 ${splits.indexOf(fastest) + 1} 公里最快，${formatPace(fastest)}${compare}`;
};

export const SplitDeviationChart = ({ splits, average }: Props) => {
  const { mean, label } = referenceOf(splits, average);
  const scale = Math.max(
    MIN_SCALE_SEC,
    ...splits.map((s) => Math.abs(s - mean))
  );
  const fastest = splits.indexOf(Math.min(...splits));
  const slowest = splits.indexOf(Math.max(...splits));
  const labelAll =
    splits.length <=
    (splits[slowest] >= SLOW_SEC ? LABEL_ALL_UP_TO_SLOW : LABEL_ALL_UP_TO);

  return (
    <>
      <p className="mt-3 text-[13px] text-[var(--color-ink-2)]">
        {summaryText(splits, mean)}
      </p>
      <div className="relative mt-3 h-28">
        <div
          aria-hidden
          className="absolute inset-x-0 top-1/2 border-t border-dashed border-[var(--color-ink-3)]"
        />
        <ol className="relative flex h-full gap-[3px]">
          {splits.map((s, i) => {
            const faster = s <= mean;
            const size = `${(Math.abs(s - mean) / scale) * (BAR_AREA / 2)}%`;
            const edge = faster ? { bottom: '50%' } : { top: '50%' };
            const labelEdge = `calc(50% + ${size} + 2px)`;
            return (
              <li key={i} className="relative flex-1">
                <span className="sr-only">
                  第 {i + 1} 公里，配速 {formatPace(s)}
                </span>
                <span
                  className={`absolute inset-x-0 mx-auto block max-w-5 ${
                    faster ? 'rounded-t-[2px]' : 'rounded-b-[2px]'
                  }`}
                  style={{
                    ...edge,
                    height: size,
                    background:
                      i === fastest
                        ? 'var(--color-accent)'
                        : 'var(--color-climb-bar)',
                  }}
                />
                {(labelAll || i === fastest || i === slowest) && (
                  <span
                    aria-hidden
                    className={`tnum absolute left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10.5px] leading-none ${
                      i === fastest
                        ? 'font-bold text-[var(--color-ink)]'
                        : 'text-[var(--color-ink-2)]'
                    }`}
                    style={faster ? { bottom: labelEdge } : { top: labelEdge }}
                  >
                    {formatPace(s)}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <div
        aria-hidden
        className="tnum mt-1 flex gap-[3px] font-mono text-[10.5px] text-[var(--color-ink-3)]"
      >
        {labelAll ? (
          splits.map((_, i) => (
            <span key={i} className="min-w-0 flex-1 text-center">
              {i + 1}
            </span>
          ))
        ) : (
          <span>1</span>
        )}
        {!labelAll && <span className="ml-auto">{splits.length}</span>}
      </div>
      <p className="mt-2 text-[11px] text-[var(--color-ink-3)]">
        横轴是第几公里；虚线是{label} {formatPace(mean)}，上快下慢
      </p>
    </>
  );
};
