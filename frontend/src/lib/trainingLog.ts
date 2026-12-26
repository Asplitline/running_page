import type { Activity, SplitPace } from '@/data/types';
import { durationToSeconds } from './analytics';
import { toKm } from './format';

// 训练档案二级页面(日/月/年/总) 的聚合纯函数。
// 参照老前端 src/components/ActivityList/index.tsx 的聚合规则重写，
// 风格对齐本文件所在目录既有代码。

const isRun = (a: Activity): boolean => a.type === 'Run';
const yearOf = (a: Activity): number => Number(a.start_date_local.slice(0, 4));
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
    avgPaceSec: meters > 0 ? Math.round(seconds / (meters / 1000)) : 0,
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
  firstWeekday: number; // 当月 1 号是周几(0=周一 ... 6=周日),日历网格首格偏移用
}

const daysInMonth = (year: number, month1to12: number): number =>
  new Date(year, month1to12, 0).getDate();

// 最近 N 个月的月度汇总 (按数据里最新月份倒推，不依赖 Date.now())
export const monthlyLog = (activities: Activity[], months = 12): MonthLog[] => {
  const runs = activities.filter(isRun);
  if (runs.length === 0) return [];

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
        firstWeekday: (jsWeekday + 6) % 7,
      };
    })
    .sort((a, b) => a.month.localeCompare(b.month)) // 时间升序，供图表从左到右展示
    .map((m, i, all) => ({
      ...m,
      prevMonthKm: i === 0 ? null : all[i - 1].distanceKm,
    }));
};

// ---- 年视图 ----

export interface YearLog extends PeriodMetrics {
  year: number;
  monthlyChartValues: { month: number; km: number }[]; // month=1~12
  personalRecords: TrainingLogPersonalRecord[]; // 该年内各距离档最好成绩

  // ---- 补充维度 (卡片扩展信息用) ----
  elevationGainM: number; // 全年累计爬升(米);无爬升数据的活动按 0 计
  activeWeeks: number; // 有跑步记录的自然周数(ISO 周)
  longestStreakDays: number; // 全年最长连跑天数
  peakMonth: { month: number; km: number } | null; // 里程最高的月份
  weekPulse: number[]; // 全年 53 个 ISO 周的周里程(下标 0=第1周),无跑动为 0

  // ---- 同比 (与前一个有数据的年份对比;最早一年为 null) ----
  prev: YearComparison | null;
}

// 同比：正数表示"比去年多/长"，配速与 PB 用秒差(负数=更快)。
export interface YearComparison {
  year: number; // 被比较的上一年
  distanceKmDelta: number;
  distanceRatio: number | null; // 里程变化比例(0.12 = +12%);上年为 0 则 null
  avgPaceSecDelta: number; // 配速秒差,负数代表今年更快
  prBySecondsDelta: Map<string, number>; // PB key -> 秒差(负数=今年更快)
}

// 全年最长连跑天数:按去重后的日期序列找连续自然日。
const longestDailyStreak = (dates: Set<string>): number => {
  const sorted = [...dates].sort();
  let longest = 0;
  let cur = 0;
  let prevTs: number | null = null;
  for (const d of sorted) {
    const ts = new Date(`${d}T00:00:00`).getTime();
    cur = prevTs !== null && ts - prevTs === 86_400_000 ? cur + 1 : 1;
    longest = Math.max(longest, cur);
    prevTs = ts;
  }
  return longest;
};

// ISO 周序号:用于统计"全年有多少周在跑"。
const isoWeekKey = (dateStr: string): string => {
  const d = new Date(`${dateStr}T00:00:00`);
  const target = new Date(d.getTime());
  // ISO: 周四决定归属年
  target.setDate(target.getDate() + 3 - ((d.getDay() + 6) % 7));
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  firstThursday.setDate(
    firstThursday.getDate() + 3 - ((firstThursday.getDay() + 6) % 7)
  );
  const week =
    1 +
    Math.round((target.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
  return `${target.getFullYear()}-W${week}`;
};

const compareYears = (cur: YearLog, prev: YearLog): YearComparison => {
  const prevPr = new Map(prev.personalRecords.map((p) => [p.key, p.seconds]));
  const prBySecondsDelta = new Map<string, number>();
  for (const pb of cur.personalRecords) {
    const before = prevPr.get(pb.key);
    if (before !== undefined) prBySecondsDelta.set(pb.key, pb.seconds - before);
  }
  return {
    year: prev.year,
    distanceKmDelta: Math.round((cur.distanceKm - prev.distanceKm) * 10) / 10,
    distanceRatio:
      prev.distanceKm > 0
        ? (cur.distanceKm - prev.distanceKm) / prev.distanceKm
        : null,
    avgPaceSecDelta: cur.avgPaceSec - prev.avgPaceSec,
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
    const weekKeys = new Set<string>();
    for (const a of yearRuns) {
      elevation += a.elevation_gain ?? 0;
      const day = a.start_date_local.slice(0, 10);
      dayKeys.add(day);
      weekKeys.add(isoWeekKey(day));
    }

    const monthlyChartValues = [...monthlyMap.entries()].map(
      ([month, km]) => ({ month, km: Math.round(km * 10) / 10 })
    );
    const peakMonth = monthlyChartValues.reduce<{
      month: number;
      km: number;
    } | null>((best, m) => (m.km > 0 && (!best || m.km > best.km) ? m : best), null);

    // 周脉冲:按 ISO 周号累计里程。年内周号 1~53,补齐成定长数组便于渲染。
    const weekPulse = new Array(53).fill(0) as number[];
    for (const a of yearRuns) {
      const key = isoWeekKey(a.start_date_local.slice(0, 10));
      const wk = Number(key.split('-W')[1]);
      if (wk >= 1 && wk <= 53) weekPulse[wk - 1] += a.distance / 1000;
    }

    return {
      year,
      ...computePeriodMetrics(yearRuns),
      monthlyChartValues,
      weekPulse: weekPulse.map((v) => Math.round(v * 10) / 10),
      personalRecords: trainingLogPersonalRecords(yearRuns),
      elevationGainM: Math.round(elevation),
      activeWeeks: weekKeys.size,
      longestStreakDays: longestDailyStreak(dayKeys),
      peakMonth,
      prev: null,
    };
  });

  // 同比挂载:与紧邻的前一个有数据的年份比
  return base.map((y, i) => (i === 0 ? y : { ...y, prev: compareYears(y, base[i - 1]) }));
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
