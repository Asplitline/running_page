import { Link } from 'react-router-dom';
import type { Activity } from '@/data/types';
import { formatDateCn } from '@/lib/format';
import { heatLevel } from '@/lib/stats';
import type { DayCell } from '@/lib/stats';
import { Tooltip } from '@/components/ui/Tooltip';
import { HEAT_LEVEL_BG } from './heatPalette';

// 热力图的一格。没跑的日子只有提示；跑了一次直接进详情；跑了多次先列出来选。

// after 把点击范围撑满格子间距(3px 的一半)，手机上格子只有十来 px，缝隙里点空很恼人。
// 描边用墨色：橙色强调色压在橙色格子上看不出来
const RUN_CELL_CLASS =
  "relative block cursor-pointer rounded-[2px] outline-offset-1 outline-[var(--color-ink)] after:absolute after:-inset-[1.5px] after:content-[''] hover:outline-1 focus-visible:outline-2 aria-expanded:outline-2";

interface Props {
  date: string;
  size: number;
  isFuture: boolean;
  day?: DayCell; // 当天没跑则为空
  runs: Activity[];
  focusable: boolean; // 整张图只留一格进 Tab 序列，其余用方向键到达
  pickerId: string;
  expanded: boolean;
  onToggle: (date: string) => void;
}

export const HeatmapDayCell = ({
  date,
  size,
  isFuture,
  day,
  runs,
  focusable,
  pickerId,
  expanded,
  onToggle,
}: Props) => {
  const style = {
    height: size,
    width: size,
    background: isFuture
      ? 'var(--color-heat-future)'
      : HEAT_LEVEL_BG[heatLevel(day?.distanceKm ?? 0)],
  };
  const tip = day
    ? ` · ${day.distanceKm}km · ${day.count} 次`
    : isFuture
      ? ' · 未来'
      : ' · 未跑';

  const cell = () => {
    if (!day) return <div className="rounded-[2px]" style={style} />;

    const shared = {
      'data-day': date,
      className: RUN_CELL_CLASS,
      style,
      tabIndex: focusable ? 0 : -1,
    };
    if (runs.length === 1) {
      return (
        <Link
          {...shared}
          to={`/runs/${runs[0].run_id}`}
          aria-label={`${formatDateCn(date)}，${day.distanceKm} 公里`}
        />
      );
    }
    return (
      <button
        {...shared}
        type="button"
        aria-label={`${formatDateCn(date)}，${runs.length} 次共 ${day.distanceKm} 公里`}
        aria-expanded={expanded}
        aria-controls={expanded ? pickerId : undefined}
        onClick={() => onToggle(date)}
      />
    );
  };

  return (
    <Tooltip
      content={
        <span className="tnum font-mono">
          {date}
          {tip}
        </span>
      }
    >
      {cell()}
    </Tooltip>
  );
};
