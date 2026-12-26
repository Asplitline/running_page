import type { Activity } from '@/data/types';
import { toKm } from './format';
import { durationToSeconds } from './analytics';

// 派生统计 (纯函数)。距离/次数口径：仅 type === 'Run'。

// 年度目标里程 (km)。纯前端约定，无后端配置。
export const ANNUAL_GOAL_KM = 1000;

const isRun = (a: Activity): boolean => a.type === 'Run';
const yearOf = (a: Activity): number => Number(a.start_date_local.slice(0, 4));
const dayOf = (a: Activity): string => a.start_date_local.slice(0, 10); // YYYY-MM-DD

// 数据锚点日，代替"今天"。取全部活动而非仅 Run：最近只骑了车时，日子也确实过去了。
const anchorDay = (activities: Activity[]): string =>
  activities.reduce((max, a) => (dayOf(a) > max ? dayOf(a) : max), '');

// 闭区间 [from, to] 内的跑步。日期按字符串比较，所以 to 可以是不存在的日子
// (如 02-31)，效果就是截到月末，无需另外处理闰年与大小月。
const runsBetween = (
  activities: Activity[],
  from: string,
  to: string
): Activity[] =>
  activities.filter((a) => isRun(a) && dayOf(a) >= from && dayOf(a) <= to);

const sumMeters = (runs: Activity[]): number =>
  runs.reduce((s, a) => s + a.distance, 0);

const runKmBetween = (
  activities: Activity[],
  from: string,
  to: string
): number => toKm(sumMeters(runsBetween(activities, from, to)));

// 平均配速 秒/km = 总时长 / 总距离，无距离则 0
export const avgPaceSecOf = (meters: number, seconds: number): number =>
  meters > 0 ? Math.round(seconds / (meters / 1000)) : 0;

// 基数低于此值时百分比会放大成无意义的数字 (如 14.9→92.3 是 +519%)，改报里程差值
export const LOW_BASE_KM = 30;

// 里程涨跌。只给数值与方向，符号和文案由各处自己定；无可比基数返回 null。
export interface KmDelta {
  dir: 'up' | 'down' | 'flat';
  value: number; // 变化幅度的绝对值
  unit: '%' | 'km';
}

export const kmDelta = (km: number, baseKm: number): KmDelta | null => {
  if (baseKm <= 0) return null;
  const diff = km - baseKm;
  const lowBase = baseKm < LOW_BASE_KM;
  const value = lowBase
    ? Math.round(Math.abs(diff) * 10) / 10
    : Math.round((Math.abs(diff) / baseKm) * 100);
  const unit = lowBase ? 'km' : '%';
  if (value === 0) return { dir: 'flat', value, unit };
  return { dir: diff > 0 ? 'up' : 'down', value, unit };
};

export interface OverallStats {
  totalDistanceKm: number; // 累计跑步距离
  totalRuns: number; // 跑步总次数
  thisYearKm: number; // 指定年跑步距离
  longestRunKm: number; // 最长单次跑步
}

export const overallStats = (
  activities: Activity[],
  year: number
): OverallStats => {
  const runs = activities.filter(isRun);
  const totalMeters = runs.reduce((s, a) => s + a.distance, 0);
  const yearMeters = runs
    .filter((a) => yearOf(a) === year)
    .reduce((s, a) => s + a.distance, 0);
  const longestMeters = runs.reduce((m, a) => Math.max(m, a.distance), 0);
  return {
    totalDistanceKm: toKm(totalMeters),
    totalRuns: runs.length,
    thisYearKm: toKm(yearMeters),
    longestRunKm: toKm(longestMeters),
  };
};

// 逐日跑步聚合 (某年)。key = YYYY-MM-DD。
export interface DayCell {
  date: string;
  count: number;
  distanceKm: number;
}

export const heatmapByDay = (
  activities: Activity[],
  year: number
): Map<string, DayCell> => {
  const map = new Map<string, DayCell>();
  for (const a of activities) {
    if (!isRun(a) || yearOf(a) !== year) continue;
    const date = a.start_date_local.slice(0, 10); // YYYY-MM-DD
    const prev = map.get(date);
    const km = a.distance / 1000;
    if (prev) {
      map.set(date, {
        date,
        count: prev.count + 1,
        distanceKm: Math.round((prev.distanceKm + km) * 10) / 10,
      });
    } else {
      map.set(date, { date, count: 1, distanceKm: Math.round(km * 10) / 10 });
    }
  }
  return map;
};

// 当日跑步距离 (km)→ 热力档位 0~5。阈值按数据分布定，写死便于测试。
export const heatLevel = (distanceKm: number): 0 | 1 | 2 | 3 | 4 | 5 => {
  if (distanceKm <= 0) return 0;
  if (distanceKm < 3) return 1;
  if (distanceKm < 6) return 2;
  if (distanceKm < 10) return 3;
  if (distanceKm < 15) return 4;
  return 5;
};

// 逐年聚合 (英雄区右半三年对比用)。仅 Run。年份升序。
export interface YearStat {
  year: number;
  km: number; // 该年里程
  runs: number; // 该年次数
  avgPaceSec: number; // 平均配速 秒/km = 总时长 / 总距离 (非各次算术平均，避免距离权重失真)
  avgHr: number | null; // 平均心率 (各次均值的算术平均，无心率数据则 null)
}

export const statsByYear = (activities: Activity[]): YearStat[] => {
  // year → 累加器
  const acc = new Map<
    number,
    { meters: number; sec: number; runs: number; hrSum: number; hrN: number }
  >();
  for (const a of activities) {
    if (!isRun(a)) continue;
    const y = yearOf(a);
    const cur = acc.get(y) ?? { meters: 0, sec: 0, runs: 0, hrSum: 0, hrN: 0 };
    cur.meters += a.distance;
    cur.sec += durationToSeconds(a.moving_time);
    cur.runs += 1;
    if (a.average_heartrate != null) {
      cur.hrSum += a.average_heartrate;
      cur.hrN += 1;
    }
    acc.set(y, cur);
  }
  return [...acc.entries()]
    .map(([year, v]) => ({
      year,
      km: toKm(v.meters),
      runs: v.runs,
      avgPaceSec: avgPaceSecOf(v.meters, v.sec),
      avgHr: v.hrN > 0 ? Math.round(v.hrSum / v.hrN) : null,
    }))
    .sort((a, b) => a.year - b.year);
};

// 逐年对比的基数：上一年的跑步。锚点所在年还没过完，只取到去年同一天；往年取全年。
const previousYearRuns = (
  activities: Activity[],
  year: number
): { runs: Activity[]; samePeriod: boolean } => {
  const anchor = anchorDay(activities);
  const samePeriod = Number(anchor.slice(0, 4)) === year;
  const prev = year - 1;
  const until = samePeriod ? anchor.slice(5) : '12-31';
  return {
    runs: runsBetween(activities, `${prev}-01-01`, `${prev}-${until}`),
    samePeriod,
  };
};

export interface PreviousYearKm {
  km: number;
  samePeriod: boolean; // true = 同期口径，false = 全年口径
}

export const previousYearKm = (
  activities: Activity[],
  year: number
): PreviousYearKm => {
  const { runs, samePeriod } = previousYearRuns(activities, year);
  return { km: toKm(sumMeters(runs)), samePeriod };
};

// 上一年平均配速，口径同 previousYearKm；没有可比的跑步则 null
export const previousYearPaceSec = (
  activities: Activity[],
  year: number
): number | null => {
  const { runs } = previousYearRuns(activities, year);
  const seconds = runs.reduce(
    (s, a) => s + durationToSeconds(a.moving_time),
    0
  );
  return avgPaceSecOf(sumMeters(runs), seconds) || null;
};

// 连续打卡 (仅 Run)。周按自然周 (周一起)，一周内跑过至少一次即算。
// 不用后端的 streak 字段：它把骑行、徒步也算进连续天数。
export interface RunStreaks {
  currentWeeks: number;
  longestWeeks: number;
  longestDays: number;
}

const DAY_MS = 86_400_000;
const dayIndex = (day: string): number => Date.parse(day) / DAY_MS;
// 1970-01-01 是周四，补 3 天后整除 7 的边界正好落在周一
const weekIndex = (day: string): number => Math.floor((dayIndex(day) + 3) / 7);

// 把序号切成若干段连续区间，返回各段长度 (按时间先后)
const consecutiveLengths = (indexes: number[]): number[] => {
  const sorted = [...new Set(indexes)].sort((a, b) => a - b);
  return sorted.reduce<number[]>(
    (acc, n, i) =>
      i > 0 && n === sorted[i - 1] + 1
        ? [...acc.slice(0, -1), acc[acc.length - 1] + 1]
        : [...acc, 1],
    []
  );
};

export const runStreaks = (activities: Activity[]): RunStreaks => {
  const days = activities.filter(isRun).map(dayOf);
  if (days.length === 0) {
    return { currentWeeks: 0, longestWeeks: 0, longestDays: 0 };
  }
  const weeks = days.map(weekIndex);
  const weekRuns = consecutiveLengths(weeks);
  // 锚点周还没跑不算断 (这周还没过完)，再往前空一周才归零
  const gap = weekIndex(anchorDay(activities)) - Math.max(...weeks);
  return {
    currentWeeks: gap <= 1 ? weekRuns[weekRuns.length - 1] : 0,
    longestWeeks: Math.max(...weekRuns),
    longestDays: Math.max(...consecutiveLengths(days.map(dayIndex))),
  };
};

// 某年活跃天数 = 有跑步记录的不同日期数 (仅 Run，与热力日历同口径)。
export const activeDays = (activities: Activity[], year: number): number =>
  heatmapByDay(activities, year).size;

// 最新月里程 (英雄区"本月"用)。月份从数据取，不依赖 Date.now()，保证可复现。
export interface MonthKm {
  month: string; // YYYY-MM，无数据则空串
  km: number;
  prevKm: number; // 上月同期：上月 1 日到同一天，上月没有这一天则到月末
}

export const latestMonthKm = (activities: Activity[]): MonthKm => {
  const anchor = anchorDay(activities);
  if (!anchor) return { month: '', km: 0, prevKm: 0 };
  const month = anchor.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const prevMonth =
    m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  return {
    month,
    km: runKmBetween(activities, `${month}-01`, anchor),
    prevKm: runKmBetween(
      activities,
      `${prevMonth}-01`,
      `${prevMonth}-${anchor.slice(8)}`
    ),
  };
};

// 近 8 周跑量趋势 (首页近期状态区用)。以数据里最新一条记录所在日为锚点向前分桶，
// 不依赖 Date.now()，保证可复现。周边界 = 锚点日往前每 7 天一段 (非自然周)。
export interface WeekKm {
  weekStart: string; // YYYY-MM-DD，该周段起始日
  km: number;
}

const toDateOnly = (localDate: string): Date =>
  new Date(localDate.slice(0, 10));

export const weeklyVolume = (activities: Activity[], weeks = 8): WeekKm[] => {
  const runs = activities.filter(isRun);
  if (runs.length === 0) return [];

  const anchor = runs.reduce((m, a) => {
    const d = a.start_date_local.slice(0, 10);
    return d > m ? d : m;
  }, '');
  const anchorDate = toDateOnly(anchor);

  const buckets: WeekKm[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(anchorDate);
    start.setDate(start.getDate() - i * 7 - 6);
    const end = new Date(anchorDate);
    end.setDate(end.getDate() - i * 7);
    const meters = runs
      .filter((a) => {
        const d = toDateOnly(a.start_date_local);
        return d >= start && d <= end;
      })
      .reduce((s, a) => s + a.distance, 0);
    buckets.push({
      weekStart: start.toISOString().slice(0, 10),
      km: toKm(meters),
    });
  }
  return buckets;
};

// 本周跑量 (近 8 周趋势的最后一段，即锚点日所在的 7 天窗口)。
export const thisWeekKm = (activities: Activity[]): number => {
  const weeks = weeklyVolume(activities, 1);
  return weeks.length ? weeks[0].km : 0;
};

// 急慢性负荷比 (ACWR) = 急性负荷(近1周) / 慢性负荷(近4周周均)。
// >1.5 通常视为受伤风险升高，<0.8 视为负荷不足，理想区间 0.8~1.3。
export const acwr = (activities: Activity[]): number | null => {
  const weeks = weeklyVolume(activities, 4);
  if (weeks.length < 4) return null;
  const acute = weeks[weeks.length - 1].km;
  const chronic = weeks.reduce((s, w) => s + w.km, 0) / weeks.length;
  if (chronic === 0) return null;
  return Math.round((acute / chronic) * 100) / 100;
};

// 有完整 GPS 轨迹的跑步次数 (首页地图卡片用)。
// 注:location_country 在 CI 同步时因 SKIP_REVERSE_GEOCODE 恒为空，
// 不能用于统计"城市数"，故改用轨迹覆盖率。
export const tracksWithGpsCount = (activities: Activity[]): number =>
  activities.filter((a) => isRun(a) && a.has_gps).length;
