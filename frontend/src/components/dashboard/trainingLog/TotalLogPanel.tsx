import type { LifetimeLog } from '@/lib/trainingLog';
import {
  hasTitleSpace,
  thousandsText,
  type LifetimeClimb,
} from '@/lib/lifetimeClimb';
import { formatClock, formatDateCn, formatKm, formatPace } from '@/lib/format';
import { LifetimeClimbChart } from '@/components/charts/LifetimeClimbChart';
import { PbCell, PbGrid } from './PbCell';

// 总视图 — 只讲一件事：从第一次跑步到现在怎么累积起来的。
// 年与年的对比在「年」视图，这里不重复。

interface Props {
  lifetime: LifetimeLog;
  climb: LifetimeClimb | null;
}

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div>
    <dt className="font-mono text-[11px] text-[var(--color-ink-3)]">{label}</dt>
    <dd className="tnum mt-0.5 text-sm font-semibold">{value}</dd>
  </div>
);

export const TotalLogPanel = ({ lifetime, climb }: Props) => {
  if (!climb) {
    return <p className="text-sm text-[var(--color-ink-3)]">暂无数据</p>;
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--color-line)] bg-[var(--color-card)] p-5 sm:p-7">
      {/* 累计线左上方通常是空的，宽屏把标题区压进去 */}
      <div className="relative">
        <header
          className={`mb-6 ${
            hasTitleSpace(climb)
              ? 'lg:pointer-events-none lg:absolute lg:left-0 lg:top-0 lg:mb-0'
              : ''
          }`}
        >
          <h2 className="text-sm text-[var(--color-ink-2)]">
            从 {formatDateCn(climb.firstDate)}开始，一共跑了
          </h2>
          <p
            className="tnum text-[clamp(48px,6vw,76px)] font-extrabold leading-none tracking-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {formatKm(Math.round(lifetime.distanceKm))}
            <span className="ml-1.5 text-base font-normal tracking-normal text-[var(--color-ink-3)]">
              km
            </span>
          </p>
          <p className="mt-3 text-sm text-[var(--color-ink-2)]">
            {thousandsText(climb.thousands)}
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-3 sm:flex">
            <Fact label="次数" value={`${lifetime.count} 次`} />
            <Fact
              label="平均配速"
              value={`${formatPace(lifetime.avgPaceSec)}/km`}
            />
            <Fact label="总时长" value={formatClock(lifetime.totalSeconds)} />
            <Fact label="最长单次" value={`${lifetime.maxDistanceKm} km`} />
          </dl>
        </header>
        <LifetimeClimbChart climb={climb} />
      </div>

      {lifetime.personalRecords.length > 0 && (
        <section className="mt-8">
          <h3 className="mb-3 text-sm font-semibold">生涯最好成绩</h3>
          <PbGrid>
            {lifetime.personalRecords.map((pb) => (
              <PbCell
                key={pb.key}
                label={pb.label}
                seconds={pb.seconds}
                meters={pb.meters}
                activity={pb.activity}
              />
            ))}
          </PbGrid>
          <p className="mt-1 font-mono text-[11px] text-[var(--color-ink-3)]">
            「最快 1 / 5 / 10km」包含长跑中的分段，会比单独跑一次的成绩快。
          </p>
        </section>
      )}
    </div>
  );
};
