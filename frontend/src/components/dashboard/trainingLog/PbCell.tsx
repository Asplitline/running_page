import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Activity } from '@/data/types';
import { formatClock, formatDate, formatPace, toKm } from '@/lib/format';
import { Tooltip } from '@/components/ui/Tooltip';

// 一档成绩，点进去看那次跑步。年 / 总 / 深度分析三处共用。
// 它总是放在卡片里，所以自己不画边框和底色 (spec §4.2 不堆叠卡片)，只用顶部细线分隔。

interface Props {
  label: string;
  seconds: number;
  meters: number; // 成绩本身的距离，算配速用；分段成绩不能拿整次距离除
  activity: Activity;
  isLifetimeBest?: boolean;
  deltaSeconds?: number; // 与上一年的秒差，负 = 更快
  showDate?: boolean; // 日期直接写出来；不写时放在提示里
}

// 秒差 → "快 19 秒" / "慢 1:15"
const deltaText = (delta: number): string => {
  const abs = Math.abs(delta);
  return `${delta < 0 ? '快' : '慢'} ${abs < 60 ? `${abs} 秒` : formatClock(abs)}`;
};

export const PbCell = ({
  label,
  seconds,
  meters,
  activity,
  isLifetimeBest = false,
  deltaSeconds,
  showDate = false,
}: Props) => {
  const date = formatDate(activity.start_date_local);
  const pace = formatPace(seconds / (meters / 1000));
  const [open, setOpen] = useState(false);
  return (
    <Link
      to={`/runs/${activity.run_id}`}
      className="group block py-3 pr-4"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--color-ink-3)]">
        <span>{label}</span>
        {isLifetimeBest && (
          <span className="font-semibold text-[var(--color-z4-ink)]">PB</span>
        )}
      </div>
      {/* 整格都能触发，但提示贴着数字；数字不接收指针，开关只由整格决定 */}
      {/* 提示对读屏念不到链接上，这里补一份 */}
      <span className="sr-only">
        {!showDate && `${date}，`}每公里 {pace}
      </span>
      <Tooltip
        open={open}
        onOpenChange={setOpen}
        content={
          <span className="tnum font-mono text-xs">
            {isLifetimeBest && '生涯最好成绩 · '}
            {date} · {pace}/km
          </span>
        }
      >
        <div
          className={`tnum pointer-events-none mt-1 w-fit text-xl tracking-tight group-hover:underline group-hover:underline-offset-4 ${
            isLifetimeBest
              ? 'font-extrabold text-[var(--color-z4-ink)]'
              : 'font-semibold'
          }`}
        >
          {formatClock(seconds)}
        </div>
      </Tooltip>
      <div className="tnum mt-1 flex flex-wrap gap-x-2 font-mono text-[11px] text-[var(--color-ink-3)]">
        <span>
          {toKm(activity.distance)}km{showDate && ` · ${date}`}
        </span>
        {deltaSeconds !== undefined && deltaSeconds !== 0 && (
          <span
            className={
              deltaSeconds < 0 ? 'text-[var(--color-z2-ink)]' : undefined
            }
          >
            {deltaText(deltaSeconds)}
          </span>
        )}
      </div>
    </Link>
  );
};

export const PbGrid = ({ children }: { children: ReactNode }) => (
  <div className="grid grid-cols-2 border-t border-[var(--color-line)] sm:grid-cols-3 lg:grid-cols-5">
    {children}
  </div>
);
