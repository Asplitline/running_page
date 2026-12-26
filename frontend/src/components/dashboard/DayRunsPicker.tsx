import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { Activity } from '@/data/types';
import { formatDateCn, toKm } from '@/lib/format';

// 同一天跑了多次时，在热力图下方列出来让用户选。
// 打开时焦点移到第一条；Esc 或「收起」关闭，焦点由调用方还给原来的格子。

interface Props {
  id: string;
  date: string;
  runs: Activity[];
  onClose: () => void;
}

export const DayRunsPicker = ({ id, date, runs, onClose }: Props) => {
  const firstRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
  }, [date]);

  const title = `${formatDateCn(date)}跑了 ${runs.length} 次`;

  return (
    <div
      id={id}
      role="group"
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-2)]"
    >
      <span className="tnum mr-1">{title}</span>
      {runs.map((run, i) => (
        <Link
          key={run.run_id}
          ref={i === 0 ? firstRef : undefined}
          to={`/runs/${run.run_id}`}
          className="tnum rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-card)] px-3 py-1.5 font-mono text-[var(--color-ink)] outline-none transition-colors hover:border-[var(--color-accent)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
        >
          {run.start_date_local.slice(11, 16)} · {toKm(run.distance)}km
        </Link>
      ))}
      <button
        type="button"
        onClick={onClose}
        className="rounded-[var(--radius-sm)] px-2 py-1.5 text-[var(--color-ink-3)] outline-none hover:text-[var(--color-ink)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
      >
        收起
      </button>
    </div>
  );
};
