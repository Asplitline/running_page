import { Link } from 'react-router-dom';
import type { TrainingLogPersonalRecord } from '@/lib/trainingLog';
import { formatClock, formatDateDots, formatPace, toKm } from '@/lib/format';
import { Tooltip } from '@/components/ui/Tooltip';

// PB 秒差为负 = 今年更快 = 进步
const isImprovement = (delta: number): boolean => delta < 0;

// 秒差 → "−19s" / "+1:15"(超过 60 秒改用分秒,避免 "+675s" 这种读不出来的数)
const formatSecondsDelta = (delta: number): string => {
  const sign = delta < 0 ? '−' : '+';
  const abs = Math.abs(delta);
  if (abs < 60) return `${sign}${abs}s`;
  return `${sign}${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`;
};

// PB 卡 — 传入 deltaSeconds 且不为 0 时显示同比秒差。
export const PbCard = ({
  pb,
  isLifetimeBest,
  deltaSeconds,
}: {
  pb: TrainingLogPersonalRecord;
  isLifetimeBest: boolean;
  deltaSeconds?: number;
}) => (
  <Tooltip
    content={
      <span className="tnum font-mono text-xs">
        {isLifetimeBest && '生涯最好成绩 · '}
        {formatDateDots(pb.activity.start_date_local)} ·{' '}
        {formatPace(pb.seconds / (pb.activity.distance / 1000))}/km
      </span>
    }
  >
    <Link
      to={`/runs/${pb.activity.run_id}`}
      className="relative block rounded-[var(--radius-card)] border border-[var(--color-line)] bg-[var(--color-card-2)] p-3 transition-colors hover:border-[var(--color-accent)]"
    >
      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wide text-[var(--color-ink-3)]">
        <span>{pb.label}</span>
        {isLifetimeBest && (
          <span className="font-semibold tracking-[0.18em] text-[var(--color-accent)]">
            PB
          </span>
        )}
      </div>
      <div
        className={`tnum mt-1 text-lg tracking-tight ${
          isLifetimeBest
            ? 'font-extrabold text-[var(--color-accent)]'
            : 'font-semibold'
        }`}
      >
        {formatClock(pb.seconds)}
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-1">
        <span className="tnum font-mono text-[10px] text-[var(--color-ink-3)]">
          {toKm(pb.activity.distance)}km
        </span>
        {deltaSeconds !== undefined && deltaSeconds !== 0 && (
          <span
            className={`tnum font-mono text-[10px] ${
              isImprovement(deltaSeconds)
                ? 'text-[var(--color-route)]'
                : 'text-[var(--color-ink-3)]'
            }`}
          >
            {formatSecondsDelta(deltaSeconds)}
          </span>
        )}
      </div>
    </Link>
  </Tooltip>
);
