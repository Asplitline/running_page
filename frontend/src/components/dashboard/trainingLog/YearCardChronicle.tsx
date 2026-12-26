import type { YearLog } from '@/lib/trainingLog';
import { yearStory } from '@/lib/yearNarrative';
import { formatClock, formatPace } from '@/lib/format';
import { WeekPulseStrip } from '@/components/charts/WeekPulseStrip';
import { PbCard } from './yearCardShared';

// 年份卡 — 用完整句子而不是标签碎片来讲这一年。
// 顶部一句定性 + 一段展开 + 一句成绩落点(全部规则生成、判据不成立就不出),
// 数字退到句子下方当证据。适合:当年度总结通读,而不是扫指标。

interface Props {
  year: YearLog;
  lifetimeBestSeconds: Map<string, number>;
}

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0">
    <div className="font-mono text-[10px] text-[var(--color-ink-3)]">
      {label}
    </div>
    <div className="tnum mt-0.5 text-sm font-semibold">{value}</div>
  </div>
);

export const YearCardChronicle = ({ year, lifetimeBestSeconds }: Props) => {
  const prev = year.prev;
  const story = yearStory(year, lifetimeBestSeconds);

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--color-line)] bg-[var(--color-card)] p-5 sm:p-7">
      {/* 年份做成时间轴刻度感的行首标记 */}
      <div className="flex items-baseline gap-3">
        <span
          className="tnum text-[clamp(28px,4vw,38px)] font-extrabold leading-none tracking-tight text-[var(--color-accent)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {year.year}
        </span>
        <span className="text-base font-semibold text-[var(--color-ink)]">
          {story.headline}
        </span>
      </div>

      {/* 正文段落 — 这一版的主体 */}
      <div className="mt-3 max-w-[70ch] border-l-2 border-[var(--color-accent)] pl-4">
        <p className="text-sm leading-[1.9] text-[var(--color-ink-2)]">
          {story.body}
        </p>
        {story.record && (
          <p className="mt-1.5 text-sm font-medium leading-[1.9] text-[var(--color-ink)]">
            {story.record}
          </p>
        )}
      </div>

      <div className="mt-5">
        <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-ink-3)]">
          全年周脉冲 · 一格一周
        </p>
        <WeekPulseStrip weeks={year.weekPulse} />
      </div>

      {/* 证据行 — 句子里提到的数,在这里可核对 */}
      <div className="mt-4 grid grid-cols-2 gap-4 border-t border-[var(--color-line)] pt-4 sm:grid-cols-5">
        <Fact label="总距离" value={`${year.distanceKm}km`} />
        <Fact label="平均配速" value={`${formatPace(year.avgPaceSec)}/km`} />
        <Fact label="总时长" value={formatClock(year.totalSeconds)} />
        <Fact
          label="累计爬升"
          value={`${year.elevationGainM.toLocaleString('en-US')}m`}
        />
        <Fact label="最长连跑" value={`${year.longestStreakDays} 天`} />
      </div>

      {year.personalRecords.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {year.personalRecords.map((pb) => (
            <PbCard
              key={pb.key}
              pb={pb}
              isLifetimeBest={lifetimeBestSeconds.get(pb.key) === pb.seconds}
              deltaSeconds={prev?.prBySecondsDelta.get(pb.key)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
