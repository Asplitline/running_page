import type { Activity } from '@/data/types';
import { toKm } from './format';
import { dayDiff } from './latestRun';
import { anchorDay } from './stats';

// 「总」视图那条累计线的数据：从第一次跑步的当月 1 日画到数据锚点日。
// 横轴一律用 day (距起点的天数)，累计线和逐月柱才能共用一条时间轴。

export interface ClimbPoint {
  day: number;
  km: number; // 跑完这次之后的累计
}

export interface ClimbMonth {
  month: string; // YYYY-MM
  startDay: number;
  endDay: number; // 不含；当月未过完时截到锚点日
  km: number;
  totalKm: number; // 到月底的累计
}

export interface ClimbYear {
  year: number;
  startDay: number;
  km: number;
}

export interface ClimbMilestone {
  km: number;
  date: string; // YYYY-MM-DD
  day: number;
}

export interface LifetimeClimb {
  firstDate: string; // 第一次跑步 YYYY-MM-DD
  span: number; // 横轴总天数
  points: ClimbPoint[];
  months: ClimbMonth[];
  years: ClimbYear[];
  milestones: ClimbMilestone[];
  thousands: number[]; // 每个 1000 公里各用了多少天，按先后
}

const MILESTONE_STEP_KM = 500;
const THOUSAND_KM = 1000;

const dayOf = (a: Activity): string => a.start_date_local.slice(0, 10);

// [from, to] 覆盖的所有月份 YYYY-MM，含两端
const monthsBetween = (from: string, to: string): string[] => {
  const index = (key: string) =>
    Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;
  const first = index(from);
  return Array.from({ length: index(to) - first + 1 }, (_, i) => {
    const n = first + i;
    return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
  });
};

const sumKm = (runs: Activity[]): number =>
  toKm(runs.reduce((s, a) => s + a.distance, 0));

export const lifetimeClimb = (activities: Activity[]): LifetimeClimb | null => {
  const runs = activities
    .filter((a) => a.type === 'Run')
    .sort((a, b) => a.start_date_local.localeCompare(b.start_date_local));
  if (runs.length === 0) return null;

  const start = `${dayOf(runs[0]).slice(0, 7)}-01`;
  const last = anchorDay(activities);
  const span = dayDiff(start, last) + 1;

  const points: ClimbPoint[] = [];
  const milestones: ClimbMilestone[] = [];
  let meters = 0;
  for (const a of runs) {
    meters += a.distance;
    const day = dayDiff(start, dayOf(a));
    points.push({ day, km: meters / 1000 });
    let next = (milestones.length + 1) * MILESTONE_STEP_KM;
    while (meters / 1000 >= next) {
      milestones.push({ km: next, date: dayOf(a), day });
      next += MILESTONE_STEP_KM;
    }
  }

  const monthKeys = monthsBetween(start, last);
  const months = monthKeys.map((month, i) => ({
    month,
    startDay: dayDiff(start, `${month}-01`),
    endDay:
      i + 1 < monthKeys.length
        ? dayDiff(start, `${monthKeys[i + 1]}-01`)
        : span,
    km: sumKm(runs.filter((a) => dayOf(a).startsWith(month))),
    totalKm: sumKm(runs.filter((a) => dayOf(a).slice(0, 7) <= month)),
  }));

  const years = [...new Set(monthKeys.map((m) => m.slice(0, 4)))].map((y) => ({
    year: Number(y),
    startDay: Math.max(dayDiff(start, `${y}-01-01`), 0),
    km: sumKm(runs.filter((a) => dayOf(a).startsWith(y))),
  }));

  const marks = [
    dayOf(runs[0]),
    ...milestones.filter((m) => m.km % THOUSAND_KM === 0).map((m) => m.date),
  ];
  const thousands = marks.slice(1).map((d, i) => dayDiff(marks[i], d));

  return {
    firstDate: dayOf(runs[0]),
    span,
    points,
    months,
    years,
    milestones,
    thousands,
  };
};

// 某一天开始时的累计公里
export const kmAt = (points: ClimbPoint[], day: number): number =>
  points.reduce((km, p) => (p.day < day ? p.km : km), 0);

// 标题能不能压在图的左上角。标题在最窄的宽屏 (1024) 上占图宽约 45%，
// 线到那里时还不到四成高，标题和里程碑标签才都有空位
const TITLE_WIDTH = 0.45;
const TITLE_CLEAR_HEIGHT = 0.4;
export const hasTitleSpace = ({ points, span }: LifetimeClimb): boolean =>
  kmAt(points, span * TITLE_WIDTH) <=
  points[points.length - 1].km * TITLE_CLEAR_HEIGHT;

// 最近两个 1000 公里各花了多久；不足 1000 公里时返回空串
export const thousandsText = (thousands: number[]): string => {
  const n = thousands.length;
  if (n === 0) return '';
  const latest = `第 ${n} 个 1,000 公里用了 ${thousands[n - 1]} 天`;
  if (n === 1) return `${latest}。`;
  const diff = thousands[n - 1] - thousands[n - 2];
  const change =
    diff === 0
      ? '和上一个一样'
      : `比上一个${diff < 0 ? '快' : '慢'}了 ${Math.abs(diff)} 天`;
  return `${latest}，${change}。`;
};
