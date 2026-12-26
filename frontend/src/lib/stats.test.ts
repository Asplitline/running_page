import { afterEach, describe, expect, it } from 'vitest';
import {
  overallStats,
  weeklyVolume,
  averageWeekKm,
  acwr,
  tracksWithGpsCount,
} from './stats';
import type { Activity } from '@/data/types';

// 最小活动工厂 (对齐 analytics.test.ts 风格)
const mk = (over: Partial<Activity>): Activity =>
  ({
    run_id: 1,
    name: 'test',
    distance: 5000,
    moving_time: '0:25:00',
    type: 'Run',
    subtype: '',
    start_date: '2024-03-20 00:00:00',
    start_date_local: '2024-03-20 08:00:00',
    location_country: '',
    has_gps: false,
    average_heartrate: 150,
    max_heartrate: 165,
    average_speed: 3.3,
    average_cadence: 185,
    cadence_trend: null,
    split_paces: null,
    split_heart_rates: null,
    elevation_gain: 0,
    ...over,
  }) as Activity;

describe('overallStats', () => {
  it('距离/次数仅计 Run，排除骑行徒步', () => {
    const acts = [
      mk({ type: 'Run', distance: 5000 }),
      mk({ type: 'Run', distance: 10000 }),
      mk({ type: 'cycling', distance: 30000 }),
      mk({ type: 'hiking', distance: 8000 }),
    ];
    const s = overallStats(acts, 2024);
    expect(s.totalRuns).toBe(2);
    expect(s.totalDistanceKm).toBe(15);
  });

  it('thisYearKm 只累计指定年的 Run', () => {
    const acts = [
      mk({
        type: 'Run',
        distance: 5000,
        start_date_local: '2024-06-01 08:00:00',
      }),
      mk({
        type: 'Run',
        distance: 8000,
        start_date_local: '2025-06-01 08:00:00',
      }),
    ];
    const s = overallStats(acts, 2025);
    expect(s.thisYearKm).toBe(8);
  });

  it('longestRunKm 取最长单次 Run', () => {
    const acts = [
      mk({ type: 'Run', distance: 5000 }),
      mk({ type: 'Run', distance: 21097 }),
      mk({ type: 'cycling', distance: 50000 }),
    ];
    expect(overallStats(acts, 2024).longestRunKm).toBe(21.1);
  });

  it('空数组 → 全 0', () => {
    const s = overallStats([], 2024);
    expect(s).toEqual({
      totalDistanceKm: 0,
      totalRuns: 0,
      thisYearKm: 0,
      longestRunKm: 0,
    });
  });
});

import { heatmapByDay, heatLevel } from './stats';

describe('heatmapByDay', () => {
  it('同日多次跑步合并 count 与距离', () => {
    const acts = [
      mk({
        type: 'Run',
        distance: 5000,
        start_date_local: '2024-03-20 08:00:00',
      }),
      mk({
        type: 'Run',
        distance: 3000,
        start_date_local: '2024-03-20 18:00:00',
      }),
    ];
    const m = heatmapByDay(acts, 2024);
    const cell = m.get('2024-03-20');
    expect(cell?.count).toBe(2);
    expect(cell?.distanceKm).toBe(8);
  });

  it('只含指定年 + 仅 Run', () => {
    const acts = [
      mk({
        type: 'Run',
        distance: 5000,
        start_date_local: '2024-03-20 08:00:00',
      }),
      mk({
        type: 'Run',
        distance: 5000,
        start_date_local: '2025-03-20 08:00:00',
      }),
      mk({
        type: 'cycling',
        distance: 5000,
        start_date_local: '2024-03-21 08:00:00',
      }),
    ];
    const m = heatmapByDay(acts, 2024);
    expect(m.size).toBe(1);
    expect(m.has('2024-03-20')).toBe(true);
  });
});

describe('heatLevel', () => {
  it('0km → 0', () => expect(heatLevel(0)).toBe(0));
  it('分档边界', () => {
    expect(heatLevel(2)).toBe(1);
    expect(heatLevel(5)).toBe(2);
    expect(heatLevel(8)).toBe(3);
    expect(heatLevel(12)).toBe(4);
    expect(heatLevel(20)).toBe(5);
  });
});

import {
  statsByYear,
  previousYearKm,
  previousYearPaceSec,
  kmDelta,
  runStreaks,
  latestMonthKm,
} from './stats';

describe('statsByYear', () => {
  it('仅计 Run，按年升序分组', () => {
    const acts = [
      mk({
        type: 'Run',
        distance: 5000,
        start_date_local: '2025-06-01 08:00:00',
      }),
      mk({
        type: 'Run',
        distance: 8000,
        start_date_local: '2024-06-01 08:00:00',
      }),
      mk({
        type: 'cycling',
        distance: 30000,
        start_date_local: '2024-06-02 08:00:00',
      }),
    ];
    const ys = statsByYear(acts);
    expect(ys.map((y) => y.year)).toEqual([2024, 2025]);
    expect(ys[0]).toMatchObject({ year: 2024, km: 8, runs: 1 });
    expect(ys[1]).toMatchObject({ year: 2025, km: 5, runs: 1 });
  });

  it('平均配速 = 总时长/总距离 (加权，非各次算术平均)', () => {
    // A: 2km / 10:00 = 300 s/km; B: 8km / 32:00 = 240 s/km
    // 算术平均 = 270; 加权 = (600+1920)/(2+8) = 2520/10 = 252 s/km
    const acts = [
      mk({
        distance: 2000,
        moving_time: '0:10:00',
        start_date_local: '2025-01-01 08:00:00',
      }),
      mk({
        distance: 8000,
        moving_time: '0:32:00',
        start_date_local: '2025-01-02 08:00:00',
      }),
    ];
    expect(statsByYear(acts)[0].avgPaceSec).toBe(252);
  });

  it('平均心率对 null 兜底 (跳过无心率的次数)', () => {
    const acts = [
      mk({ average_heartrate: 150, start_date_local: '2025-01-01 08:00:00' }),
      mk({ average_heartrate: null, start_date_local: '2025-01-02 08:00:00' }),
    ];
    expect(statsByYear(acts)[0].avgHr).toBe(150);
    const noHr = [
      mk({ average_heartrate: null, start_date_local: '2025-01-01 08:00:00' }),
    ];
    expect(statsByYear(noHr)[0].avgHr).toBeNull();
  });

  it('空数组 → 空列表', () => {
    expect(statsByYear([])).toEqual([]);
  });
});

// 只关心日期与里程的用例走这个简写
const runOn = (date: string, km = 5, type = 'Run'): Activity =>
  mk({ type, distance: km * 1000, start_date_local: `${date} 08:00:00` });

describe('previousYearKm', () => {
  it('当前年 → 上一年只累计到锚点同一天 (含当天)', () => {
    const acts = [
      runOn('2025-01-01', 3),
      runOn('2025-06-15', 4),
      runOn('2025-06-16', 50),
      runOn('2026-06-15', 6),
    ];
    expect(previousYearKm(acts, 2026)).toEqual({ km: 7, samePeriod: true });
  });

  it('往年 → 上一年按全年累计', () => {
    const acts = [
      runOn('2024-01-05', 3),
      runOn('2024-12-31', 4),
      runOn('2025-02-01', 5),
      runOn('2026-06-15', 6),
    ];
    expect(previousYearKm(acts, 2025)).toEqual({ km: 7, samePeriod: false });
  });

  it('锚点为闰日 → 平年截到 2 月 28 日', () => {
    const acts = [
      runOn('2023-02-28', 3),
      runOn('2023-03-01', 50),
      runOn('2024-02-29', 6),
    ];
    expect(previousYearKm(acts, 2024).km).toBe(3);
  });

  it('锚点为平年 2 月 28 日 → 闰年的 29 日不计入', () => {
    const acts = [
      runOn('2024-02-28', 3),
      runOn('2024-02-29', 50),
      runOn('2025-02-28', 6),
    ];
    expect(previousYearKm(acts, 2025).km).toBe(3);
  });

  it('里程只计 Run，但锚点取全部活动的最新日期', () => {
    const acts = [
      runOn('2025-06-10', 3),
      runOn('2025-06-18', 4),
      runOn('2025-06-12', 90, 'cycling'),
      runOn('2026-06-15', 6),
      runOn('2026-06-20', 40, 'hiking'),
    ];
    expect(previousYearKm(acts, 2026)).toEqual({ km: 7, samePeriod: true });
  });

  it('上一年没有记录 → 0km，不会错拿更早的年份', () => {
    const acts = [runOn('2023-06-01', 9), runOn('2025-06-01', 5)];
    expect(previousYearKm(acts, 2025).km).toBe(0);
  });
});

describe('previousYearPaceSec', () => {
  const paced = (date: string, km: number, time: string, type = 'Run') =>
    mk({
      type,
      distance: km * 1000,
      moving_time: time,
      start_date_local: `${date} 08:00:00`,
    });

  it('当前年 → 去年同期的总时长 ÷ 总距离，不含锚点日之后', () => {
    const acts = [
      paced('2025-01-01', 2, '0:10:00'),
      paced('2025-06-15', 8, '0:32:00'),
      paced('2025-06-16', 10, '1:30:00'),
      paced('2025-03-01', 30, '1:00:00', 'cycling'),
      paced('2026-06-15', 5, '0:25:00'),
    ];
    expect(previousYearPaceSec(acts, 2026)).toBe(252);
  });

  it('往年 → 上一年按全年计算', () => {
    const acts = [
      paced('2024-01-05', 5, '0:25:00'),
      paced('2024-12-31', 5, '0:35:00'),
      paced('2025-02-01', 5, '0:25:00'),
      paced('2026-01-10', 5, '0:25:00'),
    ];
    expect(previousYearPaceSec(acts, 2025)).toBe(360);
  });

  it('锚点为闰日 → 平年截到 2 月 28 日', () => {
    const acts = [
      paced('2023-02-28', 5, '0:25:00'),
      paced('2023-03-01', 5, '0:50:00'),
      paced('2024-02-29', 5, '0:25:00'),
    ];
    expect(previousYearPaceSec(acts, 2024)).toBe(300);
  });

  it('同期没有跑步 → null，不会拿同期之后的记录顶上', () => {
    const acts = [
      paced('2025-12-01', 5, '0:25:00'),
      paced('2026-06-15', 5, '0:25:00'),
    ];
    expect(previousYearPaceSec(acts, 2026)).toBeNull();
  });
});

describe('kmDelta', () => {
  it('没有可比基数 → null', () => {
    expect(kmDelta(10, 0)).toBeNull();
  });

  it('基数正常 → 百分比', () => {
    expect(kmDelta(40.2, 65.2)).toEqual({ dir: 'down', value: 38, unit: '%' });
    expect(kmDelta(45, 30)).toEqual({ dir: 'up', value: 50, unit: '%' });
  });

  it('基数低于 30km → 里程差值', () => {
    expect(kmDelta(92.3, 14.9)).toEqual({ dir: 'up', value: 77.4, unit: 'km' });
  });

  it('四舍五入后为 0 → 持平', () => {
    expect(kmDelta(999, 1000)?.dir).toBe('flat');
    expect(kmDelta(5, 5)?.dir).toBe('flat');
  });
});

describe('runStreaks', () => {
  it('空数组 → 全 0', () => {
    expect(runStreaks([])).toEqual({
      currentWeeks: 0,
      longestWeeks: 0,
      longestDays: 0,
    });
  });

  it('自然周从周一起：周日与次日周一属于相邻两周', () => {
    // 2026-12-20 周日，2026-12-21 周一
    const acts = [runOn('2026-12-20'), runOn('2026-12-21')];
    expect(runStreaks(acts)).toMatchObject({
      currentWeeks: 2,
      longestWeeks: 2,
    });
  });

  it('同一周多次跑步只算 1 周', () => {
    // 2026-12-14 周一 ~ 2026-12-20 周日
    const acts = [
      runOn('2026-12-14'),
      runOn('2026-12-17'),
      runOn('2026-12-20'),
    ];
    expect(runStreaks(acts).longestWeeks).toBe(1);
  });

  it('跨年的周不会断开', () => {
    // 三周分别始于 2025-12-22、12-29 (跨年周)、2026-01-05
    const acts = [
      runOn('2025-12-24'),
      runOn('2026-01-01'),
      runOn('2026-01-07'),
    ];
    expect(runStreaks(acts).currentWeeks).toBe(3);
  });

  it('中间空一周 → 当前连续重新起算，最长保留历史值', () => {
    const acts = [
      runOn('2026-11-02'),
      runOn('2026-11-09'),
      runOn('2026-11-16'),
      runOn('2026-11-30'),
      runOn('2026-12-07'),
    ];
    expect(runStreaks(acts)).toMatchObject({
      currentWeeks: 2,
      longestWeeks: 3,
    });
  });

  it('当前周还没跑 → 沿用截至上周的连续数，不提前归零', () => {
    const acts = [
      runOn('2026-12-09'),
      runOn('2026-12-16'),
      runOn('2026-12-21', 30, 'cycling'),
    ];
    expect(runStreaks(acts).currentWeeks).toBe(2);
  });

  it('上周整周没跑 → 当前连续归零', () => {
    const acts = [
      runOn('2026-12-02'),
      runOn('2026-12-09'),
      runOn('2026-12-21', 30, 'cycling'),
    ];
    expect(runStreaks(acts)).toMatchObject({
      currentWeeks: 0,
      longestWeeks: 2,
    });
  });

  it('最长天数跨月连续、同日去重，且不把骑行算进来', () => {
    const acts = [
      runOn('2024-02-28'),
      runOn('2024-02-29'),
      runOn('2024-03-01'),
      runOn('2024-03-01'),
      runOn('2024-03-02', 30, 'cycling'),
      runOn('2024-03-03'),
    ];
    expect(runStreaks(acts).longestDays).toBe(3);
  });

  it('输入乱序不影响结果', () => {
    const acts = [
      runOn('2026-12-16'),
      runOn('2026-12-02'),
      runOn('2026-12-09'),
    ];
    expect(runStreaks(acts).currentWeeks).toBe(3);
  });
});

import { activeDays } from './stats';

describe('activeDays', () => {
  it('同日多次跑步只算 1 天，仅计指定年的 Run', () => {
    const acts = [
      mk({ type: 'Run', start_date_local: '2024-03-20 08:00:00' }),
      mk({ type: 'Run', start_date_local: '2024-03-20 18:00:00' }),
      mk({ type: 'Run', start_date_local: '2024-03-21 08:00:00' }),
      mk({ type: 'Run', start_date_local: '2025-03-22 08:00:00' }),
      mk({ type: 'cycling', start_date_local: '2024-03-25 08:00:00' }),
    ];
    expect(activeDays(acts, 2024)).toBe(2);
  });
  it('空数组 → 0', () => expect(activeDays([], 2024)).toBe(0));
});

describe('latestMonthKm', () => {
  it('本月里程，及上月截至同一天的里程', () => {
    const acts = [
      runOn('2026-07-01', 5),
      runOn('2026-07-15', 2),
      runOn('2026-07-16', 50),
      runOn('2026-08-01', 3),
      runOn('2026-08-15', 4),
      runOn('2026-07-02', 90, 'cycling'),
    ];
    expect(latestMonthKm(acts)).toEqual({ month: '2026-08', km: 7, prevKm: 7 });
  });

  it('1 月的上月是去年 12 月', () => {
    const acts = [
      runOn('2025-01-05', 50),
      runOn('2025-12-10', 6),
      runOn('2025-12-11', 50),
      runOn('2026-01-10', 4),
    ];
    expect(latestMonthKm(acts)).toEqual({ month: '2026-01', km: 4, prevKm: 6 });
  });

  it('上月天数不足 → 取上月整月，不溢出到本月', () => {
    const acts = [
      runOn('2025-02-01', 2),
      runOn('2025-02-28', 3),
      runOn('2025-03-01', 7),
      runOn('2025-03-31', 8),
    ];
    expect(latestMonthKm(acts)).toEqual({
      month: '2025-03',
      km: 15,
      prevKm: 5,
    });
  });

  it('最新记录是骑行且本月还没跑 → 本月 0km', () => {
    const acts = [runOn('2026-07-05', 5), runOn('2026-08-06', 30, 'cycling')];
    expect(latestMonthKm(acts)).toEqual({ month: '2026-08', km: 0, prevKm: 5 });
  });

  it('空数组 → 空月 0km', () => {
    expect(latestMonthKm([])).toEqual({ month: '', km: 0, prevKm: 0 });
  });
});

describe('weeklyVolume', () => {
  it('以最新记录日为锚点，按 7 天分桶累加里程', () => {
    const acts = [
      // 锚点日 2026-08-15，本周窗口 = 08-09 ~ 08-15
      mk({ distance: 5000, start_date_local: '2026-08-15 08:00:00' }),
      mk({ distance: 3000, start_date_local: '2026-08-10 08:00:00' }),
      // 上一周窗口 = 08-02 ~ 08-08
      mk({ distance: 4000, start_date_local: '2026-08-02 08:00:00' }),
    ];
    const weeks = weeklyVolume(acts, 2);
    expect(weeks).toHaveLength(2);
    expect(weeks[0]).toMatchObject({ weekStart: '2026-08-02', km: 4 });
    expect(weeks[1]).toMatchObject({ weekStart: '2026-08-09', km: 8 });
  });
  it('排除非 Run 类型', () => {
    const acts = [
      mk({
        type: 'Run',
        distance: 5000,
        start_date_local: '2026-08-15 08:00:00',
      }),
      mk({
        type: 'cycling',
        distance: 30000,
        start_date_local: '2026-08-15 08:00:00',
      }),
    ];
    expect(weeklyVolume(acts, 1)[0].km).toBe(5);
  });
  it('最近一周只骑了车 → 日子照样往前走，那周是 0', () => {
    const acts = [
      mk({ distance: 5000, start_date_local: '2026-08-08 08:00:00' }),
      mk({
        type: 'cycling',
        distance: 30000,
        start_date_local: '2026-08-15 08:00:00',
      }),
    ];
    expect(weeklyVolume(acts, 2)).toEqual([
      { weekStart: '2026-08-02', km: 5 },
      { weekStart: '2026-08-09', km: 0 },
    ]);
    expect(acwr(acts)).toBe(0);
  });
  it('空数组 → 空数组', () => {
    expect(weeklyVolume([])).toEqual([]);
  });
});

describe('weeklyVolume 跨夏令时', () => {
  const original = process.env.TZ;
  afterEach(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });

  it('每天跑 1 km，每周都是 7 km', () => {
    process.env.TZ = 'America/New_York';
    expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(240); // 时区确实生效
    const acts = Array.from({ length: 70 }, (_, i) => {
      const day = new Date(Date.UTC(2026, 2, 9 - i)).toISOString().slice(0, 10);
      return mk({ distance: 1000, start_date_local: `${day} 08:00:00` });
    });
    const weeks = weeklyVolume(acts);
    expect(weeks.map((w) => w.km)).toEqual(Array(8).fill(7));
    expect(weeks[7].weekStart).toBe('2026-03-03');
  });
});

describe('averageWeekKm', () => {
  it('停跑的周也算进平均', () => {
    const week = (km: number) => ({ weekStart: '2026-01-01', km });
    expect(averageWeekKm([week(10), week(0), week(5)])).toBe(5);
  });

  it('没有数据 → 0', () => {
    expect(averageWeekKm([])).toBe(0);
  });
});

describe('acwr', () => {
  it('急性负荷 / 慢性负荷(近4周周均)', () => {
    // 锚点 2026-08-15。4 周里程: 5,5,5,10(最新一周)km
    // 慢性 = (5+5+5+10)/4 = 6.25; 急性 = 10; acwr = 10/6.25 = 1.6
    const acts = [
      mk({ distance: 5000, start_date_local: '2026-07-25 08:00:00' }),
      mk({ distance: 5000, start_date_local: '2026-08-01 08:00:00' }),
      mk({ distance: 5000, start_date_local: '2026-08-08 08:00:00' }),
      mk({ distance: 10000, start_date_local: '2026-08-15 08:00:00' }),
    ];
    expect(acwr(acts)).toBe(1.6);
  });
  it('慢性负荷为 0 → null', () => {
    expect(acwr([])).toBeNull();
  });
});

describe('tracksWithGpsCount', () => {
  it('只计有轨迹的 Run', () => {
    const acts = [
      mk({ type: 'Run', has_gps: true }),
      mk({ type: 'Run', has_gps: false }),
      mk({ type: 'Run', has_gps: false }),
      mk({ type: 'cycling', has_gps: true }),
    ];
    expect(tracksWithGpsCount(acts)).toBe(1);
  });
  it('空数组 → 0', () => {
    expect(tracksWithGpsCount([])).toBe(0);
  });
});
