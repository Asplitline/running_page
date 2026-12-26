import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { activities } from '@/data/activities';
import {
  personalRecords,
  efficiencyByMonth,
  paceHrScatter,
} from '@/lib/analytics';
import { acwr } from '@/lib/stats';
import {
  IN_PAGE_NAV,
  parseAnalysisQuery,
  patchAnalysisQuery,
  type AnalysisQuery,
  type LogView,
  type Section,
} from '@/lib/pageQuery';
import { runYears } from '@/lib/runArchive';
import { monthlyLog, yearlyLog, lifetimeLog } from '@/lib/trainingLog';
import { usePageTitle } from '@/lib/usePageTitle';
import { EfficiencyTrend } from '@/components/charts/EfficiencyTrend';
import { PaceHrScatter } from '@/components/charts/PaceHrScatter';
import { DayLogPanel } from '@/components/dashboard/trainingLog/DayLogPanel';
import { MonthLogPanel } from '@/components/dashboard/trainingLog/MonthLogPanel';
import { YearLogPanel } from '@/components/dashboard/trainingLog/YearLogPanel';
import { lifetimeClimb } from '@/lib/lifetimeClimb';
import { TotalLogPanel } from '@/components/dashboard/trainingLog/TotalLogPanel';
import { PbCell, PbGrid } from '@/components/dashboard/trainingLog/PbCell';
import TimelinePanel from '@/components/dashboard/timeline/TimelinePanel';
import { Tabs } from '@/components/ui/Tabs';
import { TooltipProvider } from '@/components/ui/Tooltip';

// 分析页 — 训练档案 (日/月/年/总多视图) + 里程碑时间轴 + 深度分析 (PB/效率趋势/散点/ACWR)。
// 分区、视图和筛选都存在 URL 查询参数里，刷新、后退、分享链接都能回到同一状态。

// ACWR 区间判读：<0.8 负荷不足，0.8~1.3 理想，1.3~1.5 偏高，>1.5 风险升高
const acwrTone = (value: number): { label: string; color: string } => {
  if (value < 0.8) return { label: '负荷不足', color: 'var(--color-ink-3)' };
  if (value <= 1.3) return { label: '理想区间', color: 'var(--color-route)' };
  if (value <= 1.5) return { label: '负荷偏高', color: 'var(--color-z4-ink)' };
  return { label: '受伤风险升高', color: 'var(--color-z4-ink)' };
};

const Card = ({
  eyebrow,
  children,
}: {
  eyebrow: string;
  children: ReactNode;
}) => (
  <section className="mt-6 rounded-[var(--radius-card)] border border-[var(--color-line)] bg-[var(--color-card)] p-6 shadow-[var(--shadow-soft)]">
    <h2 className="eyebrow mb-4">{eyebrow}</h2>
    {children}
  </section>
);

const TRAINING_LOG_TABS: { value: LogView; label: string }[] = [
  { value: 'day', label: '日' },
  { value: 'month', label: '月' },
  { value: 'year', label: '年' },
  { value: 'total', label: '总' },
];

type PatchQuery = (
  patch: Partial<AnalysisQuery>,
  options?: { replace?: boolean }
) => void;

const TrainingLog = ({
  query,
  filterYears,
  onPatch,
}: {
  query: AnalysisQuery;
  filterYears: number[];
  onPatch: PatchQuery;
}) => {
  const months = monthlyLog(activities);
  const years = yearlyLog(activities);
  const lifetime = lifetimeLog(activities);

  return (
    <Tabs
      items={TRAINING_LOG_TABS}
      value={query.view}
      onValueChange={(view) => onPatch({ view: view as LogView })}
      ariaLabel="训练档案视图切换"
      variant="underline"
    >
      <Tabs.Panel value="day">
        <DayLogPanel
          activities={activities}
          years={filterYears}
          query={query}
          onFilter={onPatch}
          // 展开更多不算一步，后退应直接离开列表而不是一批批收起
          onShow={(show) => onPatch({ show }, { replace: true })}
        />
      </Tabs.Panel>
      <Tabs.Panel value="month">
        <MonthLogPanel months={months} />
      </Tabs.Panel>
      <Tabs.Panel value="year">
        <YearLogPanel years={years} lifetime={lifetime} />
      </Tabs.Panel>
      <Tabs.Panel value="total">
        <TotalLogPanel lifetime={lifetime} climb={lifetimeClimb(activities)} />
      </Tabs.Panel>
    </Tabs>
  );
};

const DeepAnalysis = () => {
  const pbs = personalRecords(activities);
  const effPoints = efficiencyByMonth(activities);
  const scatterPoints = paceHrScatter(activities);
  const acwrValue = acwr(activities);

  return (
    <>
      <Card eyebrow="最佳成绩 · 按整次距离">
        {pbs.length === 0 ? (
          <p className="text-sm text-[var(--color-ink-3)]">
            暂无符合距离档的记录
          </p>
        ) : (
          <PbGrid>
            {pbs.map((pb) => (
              <PbCell
                key={pb.key}
                label={pb.label}
                seconds={pb.seconds}
                meters={pb.activity.distance}
                activity={pb.activity}
                showDate
              />
            ))}
          </PbGrid>
        )}
        <p className="mt-3 font-mono text-[11px] text-[var(--color-ink-3)]">
          这里取「单次跑步的总距离」落在距离档 ±3%
          以内的最好成绩，所以没跑过的距离档不会出现。训练档案里的 PB
          是另一套口径：从分段里找最快的连续 N 公里，两者不可直接比较。
        </p>
      </Card>

      <Card eyebrow="有氧效率趋势 · 上行 = 进步">
        <EfficiencyTrend points={effPoints} />
        <p className="mt-3 font-mono text-[11px] text-[var(--color-ink-3)]">
          效率 = 速度 ÷ 心率 × 100。同心率下跑得更快，曲线上行。
        </p>
      </Card>

      <Card eyebrow="配速 · 心率散点">
        <PaceHrScatter points={scatterPoints} />
        <p className="mt-3 font-mono text-[11px] text-[var(--color-ink-3)]">
          越靠右 = 配速越快，越靠上 = 心率越高。点越大代表单次距离越长。
        </p>
      </Card>

      {acwrValue != null && (
        <Card eyebrow="训练负荷 · ACWR">
          <div className="flex items-baseline gap-3">
            <span
              className="tnum text-4xl font-bold tracking-tight"
              style={{ color: acwrTone(acwrValue).color }}
            >
              {acwrValue.toFixed(2)}
            </span>
            <span className="rounded-[var(--radius-pill)] bg-[var(--color-card-2)] px-3 py-1 font-mono text-xs text-[var(--color-ink-2)]">
              {acwrTone(acwrValue).label}
            </span>
          </div>
          <p className="mt-3 font-mono text-[11px] text-[var(--color-ink-3)]">
            急慢性负荷比 = 近 1 周跑量 ÷ 近 4 周周均跑量。理想区间 0.8~1.3，超过
            1.5 提示受伤风险升高。
          </p>
        </Card>
      )}
    </>
  );
};

const SECTION_TABS: { value: Section; label: string }[] = [
  { value: 'log', label: '训练档案' },
  { value: 'timeline', label: '里程碑' },
  { value: 'deep', label: '深度分析' },
];

const Analysis = () => {
  usePageTitle('训练分析');
  const [params, setParams] = useSearchParams();
  const years = runYears(activities);
  const query = parseAnalysisQuery(params, years);
  const patchQuery: PatchQuery = (patch, options) =>
    setParams((prev) => patchAnalysisQuery(prev, patch), {
      ...IN_PAGE_NAV,
      ...options,
    });

  return (
    <TooltipProvider delayDuration={100}>
      <main className="w-full px-6 py-8 sm:px-10 lg:px-16">
        <Link to="/" className="text-link">
          ← 首页
        </Link>

        <Tabs
          items={SECTION_TABS}
          value={query.section}
          onValueChange={(section) =>
            patchQuery({ section: section as Section })
          }
          ariaLabel="分析页分区切换"
          className="mt-3"
          listRowClassName="flex flex-wrap items-end justify-between gap-x-8 gap-y-3"
          leading={
            <h1
              className="text-3xl font-extrabold tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              训练分析
            </h1>
          }
        >
          <Tabs.Panel value="log">
            <TrainingLog
              query={query}
              filterYears={years}
              onPatch={patchQuery}
            />
          </Tabs.Panel>
          <Tabs.Panel value="timeline">
            <TimelinePanel activities={activities} />
          </Tabs.Panel>
          <Tabs.Panel value="deep">
            <DeepAnalysis />
          </Tabs.Panel>
        </Tabs>
      </main>
    </TooltipProvider>
  );
};

export default Analysis;
