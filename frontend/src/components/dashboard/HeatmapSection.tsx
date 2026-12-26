import { useSearchParams } from 'react-router-dom';
import type { Activity } from '@/data/types';
import { IN_PAGE_NAV, parseHeatYear, patchHeatYear } from '@/lib/pageQuery';
import { runYears } from '@/lib/runArchive';
import { activeDays } from '@/lib/stats';
import { Tabs } from '@/components/ui/Tabs';
import HeatLegend from './HeatLegend';
import HeatmapCalendar from './HeatmapCalendar';

// 坚持横幅 — 热力图 + 年份切换。年份记在 URL 里，从详情页后退时还停在原来那年。
// 满宽是热力图的物理需求：单行画完整年需约 760px，塞进任何分栏轨道
// 都会在常见视宽下装不下。组件内部按容器宽度自适应分段，不再溢出。

interface Props {
  activities: Activity[];
  throughDate: string; // 数据锚点日 YYYY-MM-DD，之后的格子算"未来"
}

const HeatmapSection = ({ activities, throughDate }: Props) => {
  const [params, setParams] = useSearchParams();
  const years = runYears(activities);
  const year = parseHeatYear(params, years);

  if (year === null) {
    return <p className="text-sm text-[var(--color-ink-3)]">暂无跑步记录</p>;
  }

  return (
    <Tabs
      items={years.map((y) => ({ value: String(y), label: y }))}
      value={String(year)}
      onValueChange={(value) =>
        setParams((prev) => patchHeatYear(prev, Number(value), years), {
          ...IN_PAGE_NAV,
        })
      }
      ariaLabel="热力图年份"
      variant="underline"
      listRowClassName="flex flex-wrap items-end justify-between gap-x-6 gap-y-3"
      leading={
        <div className="flex flex-auto flex-wrap items-baseline justify-between gap-x-6 gap-y-3 lg:flex-1">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <h2 className="eyebrow">坚持 · 全年热力</h2>
            <span className="flex items-baseline gap-2.5 leading-[0.9]">
              <span className="tnum text-3xl font-extrabold tracking-tight text-[var(--color-ink)]">
                {activeDays(activities, year)}
              </span>
              <span className="text-sm font-semibold text-[var(--color-ink-3)]">
                天活跃 · {year}
              </span>
            </span>
          </div>
          {/* 图例放标题行：埋在热力图下方紧贴分割线时，9px 字读不到 */}
          <HeatLegend showFuture={throughDate < `${year}-12-31`} />
        </div>
      }
    >
      {years.map((y) => (
        <Tabs.Panel key={y} value={String(y)} focusable={false}>
          <HeatmapCalendar
            activities={activities}
            year={y}
            throughDate={throughDate}
          />
        </Tabs.Panel>
      ))}
    </Tabs>
  );
};

export default HeatmapSection;
