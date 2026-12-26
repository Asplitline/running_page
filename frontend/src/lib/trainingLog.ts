import type { Activity, SplitPace } from '@/data/types';
import { durationToSeconds } from './analytics';
import { toKm } from './format';
import {
  avgPaceSecOf,
  latestMonthKm,
  LOW_BASE_KM,
  previousYearKm,
  previousYearPaceSec,
} from './stats';

// 训练档案二级页面(日/月/年/总) 的聚合纯函数。
// 参照老前端 src/components/ActivityList/index.tsx 的聚合规则重写，
// 风格对齐本文件所在目录既有代码。

export const isRun = (a: Activity): boolean => a.type === 'Run';
export const yearOf = (a: Activity): number =>
  Number(a.start_date_local.slice(0, 4));
const monthKeyOf = (a: Activity): string => a.start_date_local.slice(0, 7); // YYYY-MM

// ---- 训练档案专用 PB 算法 (与 lib/analytics.ts::personalRecords 不同源，
//      仅用于本文件的训练档案聚合，不影响分析页现有的深度分析 Tab) ----

export interface TrainingLogPersonalRecord {
  key: string;
  label: string;
  seconds: number;
  activity: Activity;
}

// 滑动窗口:从单次跑步的 split_paces 里找连续 windowSize 公里的最快配速总和(秒)。
// 对齐老前端 ActivityList/index.tsx:36-69 的 getFastestSplitWindow。
const fastestWindowInActivity = (
  splitPaces: SplitPace[] | null,
  windowSize: number
): number | null => {
  if (!splitPaces || splitPaces.length < windowSize) return null;
  const sorted = [...splitPaces].sort((a, b) => a.km - b.km);
  let best: number | null = null;
  for (let i = 0; i <= sorted.length - windowSize; i++) {
    const total = sorted
      .slice(i, i + windowSize)
      .reduce((s, p) => s + p.pace_seconds, 0);
    if (best === null || total < best) best = total;
  }
  return best;
};

// 跨全部活动求连续 windowSize 公里最快配速(1k/5k/10k 用)。
export const fastestSplitWindow = (
  activities: Activity[],
  windowSize: number
): { seconds: number; activity: Activity } | null => {
  let best: { seconds: number; activity: Activity } | null = null;
  for (const a of activities) {
    if (!isRun(a)) continue;
    const seconds = fastestWindowInActivity(a.split_paces, windowSize);
    if (seconds !== null && (best === null || seconds < best.seconds)) {
      best = { seconds, activity: a };
    }
  }
  return best;
};

// 整次距离容差匹配(半马/全马用)。非对称容差，对齐老前端 getIsMatchingRaceDistance:
// lowerBound = target*0.985, upperBound = target*1.05。targetMeters 为米。
export const matchingRaceDistance = (
  activities: Activity[],
  targetMeters: number,
  lowerRatio = 0.985,
  upperRatio = 1.05
): { seconds: number; activity: Activity } | null => {
  const lo = targetMeters * lowerRatio;
  const hi = targetMeters * upperRatio;
  let best: { seconds: number; activity: Activity } | null = null;
  for (const a of activities) {
    if (!isRun(a) || a.distance < lo || a.distance > hi) continue;
    const seconds = durationToSeconds(a.moving_time);
    if (seconds > 0 && (best === null || seconds < best.seconds)) {
      best = { seconds, activity: a };
    }
  }
  return best;
};

const TRAINING_LOG_PB_SPECS = [
  { key: '1k', label: '1km', kind: 'window' as const, windowSize: 1 },
  { key: '5k', label: '5km', kind: 'window' as const, windowSize: 5 },
  { key: '10k', label: '10km', kind: 'window' as const, windowSize: 10 },
  { key: 'half', label: '半马', kind: 'race' as const, meters: 21097.5 },
  { key: 'full', label: '全马', kind: 'race' as const, meters: 42195 },
];

// 5 档 PB(1k/5k/10k/半马/全马)，供训练档案页(日/月/年/总)专用。
export const trainingLogPersonalRecords = (
  activities: Activity[]
): TrainingLogPersonalRecord[] => {
  const out: TrainingLogPersonalRecord[] = [];
  for (const spec of TRAINING_LOG_PB_SPECS) {
    const found =
      spec.kind === 'window'
        ? fastestSplitWindow(activities, spec.windowSize)
        : matchingRaceDistance(activities, spec.meters);
    if (found) {
      out.push({
        key: spec.key,
        label: spec.label,
        seconds: found.seconds,
        activity: found.activity,
      });
    }
  }
  return out;
};

// 通用 4 项指标(月/年视图共用):总距离/平均配速/最长单次/总时长/次数。
interface PeriodMetrics {
  distanceKm: number;
  avgPaceSec: number;
  maxDistanceKm: number;
  totalSeconds: number;
  count: number;
}

const computePeriodMetrics = (runs: Activity[]): PeriodMetrics => {
  let meters = 0;
  let seconds = 0;
  let maxMeters = 0;
  for (const a of runs) {
    meters += a.distance;
    seconds += durationToSeconds(a.moving_time);
    maxMeters = Math.max(maxMeters, a.distance);
  }
  return {
    distanceKm: toKm(meters),
    avgPaceSec: avgPaceSecOf(meters, seconds),
    maxDistanceKm: toKm(maxMeters),
    totalSeconds: seconds,
    count: runs.length,
  };
};

// ---- 日视图 ----

// 最近 N 条跑步 (倒序，最新在前)
export const dailyActivities = (
  activities: Activity[],
  limit = 20
): Activity[] =>
  [...activities]
    .filter(isRun)
    .sort((a, b) => b.start_date_local.localeCompare(a.start_date_local))
    .slice(0, limit);

// ---- 月视图 ----

// 当月训练节奏:最长连跑天数与最长休息间隔。
// 输入为 monthlyLog 产出的 dailyChartValues(day 连续、km=0 表示当天没跑)。
export const streakStats = (
  days: { day: number; km: number }[]
): { longestRun: number; longestGap: number } => {
  let longestRun = 0;
  let longestGap = 0;
  let curRun = 0;
  let curGap = 0;

  for (const d of days) {
    if (d.km > 0) {
      curRun += 1;
      curGap = 0;
      longestRun = Math.max(longestRun, curRun);
    } else {
      curGap += 1;
      curRun = 0;
      longestGap = Math.max(longestGap, curGap);
    }
  }
  return { longestRun, longestGap };
};

export interface MonthLog extends PeriodMetrics {
  month: string; // "2024-03"
  dailyChartValues: { day: number; km: number }[]; // 当月每日里程(day=1~当月天数)
  prevMonthKm: number | null; // 上一相邻月里程,供跨月对比;最早一月为 null
  prevSamePeriod: boolean; // true = 本月未过完,上月只累计到同一天;false = 上月全月
  firstWeekday: number; // 当月 1 号是周几(0=周一 ... 6=周日),日历网格首格偏移用
}

const daysInMonth = (year: number, month1to12: number): number =>
  new Date(year, month1to12, 0).getDate();

// 最近 N 个月的月度汇总 (按数据里最新月份倒推，不依赖 Date.now())
export const monthlyLog = (activities: Activity[], months = 12): MonthLog[] => {
  const runs = activities.filter(isRun);
  if (runs.length === 0) return [];

  const latest = latestMonthKm(activities);
  const monthKeys = [...new Set(runs.map(monthKeyOf))].sort().reverse();
  const targetMonths = monthKeys.slice(0, months);

  return targetMonths
    .map((month) => {
      const [y, m] = month.split('-').map(Number);
      const dim = daysInMonth(y, m);
      const dailyMap = new Map<number, number>();
      for (let d = 1; d <= dim; d++) dailyMap.set(d, 0);

      const monthRuns = runs.filter((a) => monthKeyOf(a) === month);
      for (const a of monthRuns) {
        const day = Number(a.start_date_local.slice(8, 10));
        dailyMap.set(day, (dailyMap.get(day) ?? 0) + a.distance / 1000);
      }

      // getDay() 0=周日,这里转成 0=周一 ... 6=周日,与日历网格列序一致
      const jsWeekday = new Date(y, m - 1, 1).getDay();

      return {
        month,
        ...computePeriodMetrics(monthRuns),
        dailyChartValues: [...dailyMap.entries()].map(([day, km]) => ({
          day,
          km: Math.round(km * 10) / 10,
        })),
        prevMonthKm: null as number | null,
        prevSamePeriod: month === latest.month,
        firstWeekday: (jsWeekday + 6) % 7,
      };
    })
    .sort((a, b) => a.month.localeCompare(b.month)) // 时间升序，供图表从左到右展示
    .map((m, i, all) => {
      if (m.prevSamePeriod) return { ...m, prevMonthKm: latest.prevKm };
      return { ...m, prevMonthKm: i === 0 ? null : all[i - 1].distanceKm };
    });
};

// ---- 年视图 ----

export interface YearLog extends PeriodMetrics {
  year: number;
  inProgress: boolean; // true = 数据里最新的一年,还没过完,同比只取去年同期
  monthlyChartValues: { month: number; km: number }[]; // month=1~12
  personalRecords: TrainingLogPersonalRecord[]; // 该年内各距离档最好成绩

  // ---- 补充维度 (卡片扩展信息用) ----
  elevationGainM: number; // 全年累计爬升(米);无爬升数据的活动按 0 计
  activeWeeks: number; // 有跑步记录的自然周数(周一起始)
  longestStreakDays: number; // 全年最长连跑天数
  peakMonth: { month: number; km: number } | null; // 里程最高的月份
  weekPulse: number[]; // 全年每个自然周的里程(53 或 54 项,下标 0=含 1 月 1 日的那周),无跑动为 0

  // ---- 同比 (与前一个有数据的年份对比;最早一年为 null) ----
  prev: YearComparison | null;
}

// 同比：正数表示"比去年多/长"，配速与 PB 用秒差(负数=更快)。
// 未过完的年份,里程与配速只比去年同期;PB 始终比去年全年最好,那才是要破的成绩。
export interface YearComparison {
  year: number; // 被比较的上一年
  distanceKmDelta: number | null; // 无可比里程则 null
  distanceRatio: number | null; // 里程变化比例(0.12 = +12%);无可比里程或同期基数过低则 null
  avgPaceSecDelta: number | null; // 配速秒差,负数代表今年更快;无可比配速则 null
  prBySecondsDelta: Map<string, number>; // PB key -> 秒差(负数=今年更快)
}

// 日期转 UTC 天序号。日历运算不能用本地时间戳:夏令时切换日只有 23 或 25 小时。
const utcDayIndex = (dateStr: string): number =>
  Date.parse(`${dateStr}T00:00:00Z`) / 86_400_000;

// 全年最长连跑天数:按去重后的日期序列找连续自然日。
const longestDailyStreak = (dates: Set<string>): number => {
  const days = [...dates].map(utcDayIndex).sort((a, b) => a - b);
  let longest = 0;
  let cur = 0;
  days.forEach((day, i) => {
    cur = i > 0 && day - days[i - 1] === 1 ? cur + 1 : 1;
    longest = Math.max(longest, cur);
  });
  return longest;
};

// 该日是当年第几个自然周(周一起始,从 0 开始;年初年末可能不足 7 天)。
// 不用 ISO 周号:它会把年初年末的几天划给相邻年份。
const weekIndexInYear = (dateStr: string): number => {
  const jan1 = `${dateStr.slice(0, 4)}-01-01`;
  const jan1Weekday = (new Date(`${jan1}T00:00:00Z`).getUTCDay() + 6) % 7; // 0=周一
  return Math.floor(
    (utcDayIndex(dateStr) - utcDayIndex(jan1) + jan1Weekday) / 7
  );
};

const compareYears = (
  cur: YearLog,
  prev: YearLog,
  activities: Activity[]
): YearComparison => {
  const prevPr = new Map(prev.personalRecords.map((p) => [p.key, p.seconds]));
  const prBySecondsDelta = new Map<string, number>();
  for (const pb of cur.personalRecords) {
    const before = prevPr.get(pb.key);
    if (before !== undefined) prBySecondsDelta.set(pb.key, pb.seconds - before);
  }
  const baseKm = cur.inProgress
    ? previousYearKm(activities, cur.year).km
    : prev.distanceKm;
  const basePaceSec = cur.inProgress
    ? previousYearPaceSec(activities, cur.year)
    : prev.avgPaceSec;
  // 年初同期只有几公里时,比例会大得没有意义
  const ratioUsable = baseKm > 0 && (!cur.inProgress || baseKm >= LOW_BASE_KM);
  return {
    year: prev.year,
    distanceKmDelta:
      baseKm > 0 ? Math.round((cur.distanceKm - baseKm) * 10) / 10 : null,
    distanceRatio: ratioUsable ? (cur.distanceKm - baseKm) / baseKm : null,
    avgPaceSecDelta: basePaceSec ? cur.avgPaceSec - basePaceSec : null,
    prBySecondsDelta,
  };
};

export const yearlyLog = (activities: Activity[]): YearLog[] => {
  const runs = activities.filter(isRun);
  const years = [...new Set(runs.map(yearOf))].sort((a, b) => a - b);

  const base: YearLog[] = years.map((year) => {
    const yearRuns = runs.filter((a) => yearOf(a) === year);
    const monthlyMap = new Map<number, number>();
    for (let m = 1; m <= 12; m++) monthlyMap.set(m, 0);
    for (const a of yearRuns) {
      const month = Number(a.start_date_local.slice(5, 7));
      monthlyMap.set(month, (monthlyMap.get(month) ?? 0) + a.distance / 1000);
    }

    let elevation = 0;
    const dayKeys = new Set<string>();
    const activeWeekIndexes = new Set<number>();
    const weekPulse = new Array<number>(
      weekIndexInYear(`${year}-12-31`) + 1
    ).fill(0);
    for (const a of yearRuns) {
      elevation += a.elevation_gain ?? 0;
      const day = a.start_date_local.slice(0, 10);
      dayKeys.add(day);
      const week = weekIndexInYear(day);
      activeWeekIndexes.add(week);
      weekPulse[week] += a.distance / 1000;
    }

    const monthlyChartValues = [...monthlyMap.entries()].map(
      ([month, km]) => ({ month, km: Math.round(km * 10) / 10 })
    );
    const peakMonth = monthlyChartValues.reduce<{
      month: number;
      km: number;
    } | null>((best, m) => (m.km > 0 && (!best || m.km > best.km) ? m : best), null);

    return {
      year,
      inProgress: previousYearKm(activities, year).samePeriod,
      ...computePeriodMetrics(yearRuns),
      monthlyChartValues,
      weekPulse: weekPulse.map((v) => Math.round(v * 10) / 10),
      personalRecords: trainingLogPersonalRecords(yearRuns),
      elevationGainM: Math.round(elevation),
      activeWeeks: activeWeekIndexes.size,
      longestStreakDays: longestDailyStreak(dayKeys),
      peakMonth,
      prev: null,
    };
  });

  // 同比挂载:与紧邻的前一个有数据的年份比
  return base.map((y, i) =>
    i === 0 ? y : { ...y, prev: compareYears(y, base[i - 1], activities) }
  );
};

// ---- 总(Lifetime)视图 ----

export interface LifetimeLog extends PeriodMetrics {
  yearlyTrend: { year: number; km: number }[];
  personalRecords: TrainingLogPersonalRecord[]; // 生涯 PB
  milestoneText: string; // 里程碑文案(对齐老前端 getLifetimeMilestoneText)
  peakYearText: string; // 峰值年份说明文案
  peakYear: { year: number; km: number } | null; // 历年里程最高的一年
}

// 生涯累计里程碑阈值(km)。对齐老前端 LifetimePeriodCard.tsx 的单阈值二元判断。
const LIFETIME_MILESTONE_KM = 2000;

const milestoneText = (totalKm: number): string => {
  const rounded = Math.floor(totalKm);
  return rounded >= LIFETIME_MILESTONE_KM
    ? `已突破 ${LIFETIME_MILESTONE_KM} km 里程碑`
    : `累计 ${rounded} km，继续冲刺`;
};

const peakYearText = (peakYear: { year: number; km: number } | null): string =>
  peakYear ? `${peakYear.year} 是你的跑量峰值年` : '继续积累你的年度峰值';

export const lifetimeLog = (activities: Activity[]): LifetimeLog => {
  const runs = activities.filter(isRun);
  const metrics = computePeriodMetrics(runs);
  const years = yearlyLog(activities);
  const yearlyTrend = years.map((y) => ({ year: y.year, km: y.distanceKm }));
  const peakYear = yearlyTrend.length
    ? yearlyTrend.reduce((a, b) => (b.km > a.km ? b : a))
    : null;

  return {
    ...metrics,
    yearlyTrend,
    personalRecords: trainingLogPersonalRecords(runs),
    milestoneText: milestoneText(metrics.distanceKm),
    peakYearText: peakYearText(peakYear),
    peakYear,
  };
};
