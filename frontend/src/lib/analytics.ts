import type { Activity } from '@/data/types';

// 派生分析计算 (纯函数)。数值计算必须有测试兜底。

// 口径统一：跑步指标只认 type === 'Run'。
// activities.json 里混有 cycling/hiking/other，骑行同心率下速度远高于跑步，
// 一旦混入会同时污染 PB 与有氧效率 (实测 10K PB 曾被一次室内骑行顶成 32:53)。
const isRun = (a: Activity): boolean => a.type === 'Run';

// "H:MM:SS.ffffff" → 秒
export const durationToSeconds = (raw: string): number => {
  if (!raw) return 0;
  const [hms] = raw.split('.');
  const parts = hms.split(':').map(Number);
  if (parts.some(isNaN)) return 0;
  const [h, m, s] = parts.length === 3 ? parts : [0, ...parts];
  return h * 3600 + m * 60 + s;
};

// 平均配速比最快一公里还快出这么多，只能是用时没记全
const IMPLAUSIBLE_RATIO = 0.8;

// 单次跑步的配速 (秒/km)，全站只用这一个口径：用时 ÷ 距离，和页面上的用时、距离能对上。
// 手表的 average_speed 只在缺用时、或用时明显没记全时兜底
// (2025-04-18 那次 5.8km 只记了 11:44，每公里却都在 5:13 以上)。
export const paceSeconds = (a: Activity): number | null => {
  const watchPace = a.average_speed ? 1000 / a.average_speed : null;
  const sec = durationToSeconds(a.moving_time);
  if (sec <= 0 || a.distance <= 0) return watchPace && Math.round(watchPace);

  const pace = sec / (a.distance / 1000);
  const fastestKm = Math.min(
    ...(a.split_paces ?? []).map((s) => s.pace_seconds)
  );
  const isIncomplete =
    a.split_paces?.length && pace < fastestKm * IMPLAUSIBLE_RATIO;
  return Math.round(isIncomplete && watchPace ? watchPace : pace);
};

// PB 距离档定义 (米，含容差)
// soloLabel：短距离还有一套「长跑中最快一段」的成绩 (lib/trainingLog.ts)，会比这里快，
// 凡是单独拿出来说的地方都要写明是单独跑的，否则两个数看着矛盾
export const PB_DISTANCES = [
  {
    key: '5k',
    label: '5K',
    soloLabel: '单独跑 5K',
    meters: 5000,
    tolerance: 0.03,
  },
  {
    key: '10k',
    label: '10K',
    soloLabel: '单独跑 10K',
    meters: 10000,
    tolerance: 0.03,
  },
  {
    key: 'half',
    label: '半马',
    soloLabel: '半马',
    meters: 21097,
    tolerance: 0.03,
  },
  {
    key: 'full',
    label: '全马',
    soloLabel: '全马',
    meters: 42195,
    tolerance: 0.03,
  },
] as const;

export interface PersonalRecord {
  key: string;
  label: string;
  activity: Activity;
  seconds: number;
}

// 各距离最好成绩 (取符合距离档、用时最短的一次)
export const personalRecords = (activities: Activity[]): PersonalRecord[] => {
  const records: PersonalRecord[] = [];
  for (const dist of PB_DISTANCES) {
    const lo = dist.meters * (1 - dist.tolerance);
    const hi = dist.meters * (1 + dist.tolerance);
    const candidates = activities
      .filter((a) => isRun(a) && a.distance >= lo && a.distance <= hi)
      .map((a) => ({ activity: a, seconds: durationToSeconds(a.moving_time) }))
      .filter((c) => c.seconds > 0);
    if (!candidates.length) continue;
    const best = candidates.reduce((a, b) => (b.seconds < a.seconds ? b : a));
    records.push({
      key: dist.key,
      label: dist.label,
      activity: best.activity,
      seconds: best.seconds,
    });
  }
  return records;
};

// 有氧效率:速度/心率 × 100(越高越好 —— 同心率跑得更快 = 进步)
// 不取整:月均值只在 1.6~2.0 之间,取到 1 位小数曲线会变成台阶
export const aerobicEfficiency = (a: Activity): number | null => {
  const pace = paceSeconds(a);
  if (!a.average_heartrate || !pace) return null;
  return (1000 / pace / a.average_heartrate) * 100;
};

// 按月聚合有氧效率 (月均),用于趋势
export interface EfficiencyPoint {
  month: string; // "2024-03"
  value: number;
  count: number;
}

// 配速 - 心率散点 (分析页用)。每次跑步一个点：配速 (秒/km，越小越快) × 平均心率。
export interface PaceHrPoint {
  runId: number;
  paceSecPerKm: number;
  hr: number;
  distanceKm: number;
}

export const paceHrScatter = (activities: Activity[]): PaceHrPoint[] =>
  activities.filter(isRun).flatMap((a) => {
    const pace = paceSeconds(a);
    if (pace === null || !a.average_heartrate) return [];
    return {
      runId: a.run_id,
      paceSecPerKm: pace,
      hr: Math.round(a.average_heartrate),
      distanceKm: Math.round((a.distance / 1000) * 10) / 10,
    };
  });

export const efficiencyByMonth = (
  activities: Activity[]
): EfficiencyPoint[] => {
  const map = new Map<string, number[]>();
  for (const a of activities) {
    if (!isRun(a)) continue;
    const eff = aerobicEfficiency(a);
    if (eff == null) continue;
    const month = a.start_date_local.slice(0, 7);
    const arr = map.get(month) ?? [];
    arr.push(eff);
    map.set(month, arr);
  }
  return [...map.entries()]
    .map(([month, vals]) => ({
      month,
      value: vals.reduce((s, v) => s + v, 0) / vals.length,
      count: vals.length,
    }))
    .sort((a, b) => a.month.localeCompare(b.month));
};
