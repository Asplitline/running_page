import {
  dailyActivities,
  monthlyLog,
  streakStats,
  yearlyLog,
  lifetimeLog,
  fastestSplitWindow,
  matchingRaceDistance,
  trainingLogPersonalRecords,
} from './trainingLog';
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

describe('dailyActivities', () => {
  it('倒序取最近 N 条，仅 Run', () => {
    const acts = [
      mk({ run_id: 1, start_date_local: '2024-01-01 08:00:00' }),
      mk({ run_id: 2, start_date_local: '2024-01-03 08:00:00' }),
      mk({ run_id: 3, start_date_local: '2024-01-02 08:00:00' }),
      mk({
        run_id: 4,
        type: 'cycling',
        start_date_local: '2024-01-04 08:00:00',
      }),
    ];
    const result = dailyActivities(acts, 2);
    expect(result.map((a) => a.run_id)).toEqual([2, 3]);
  });
  it('limit 默认 20', () => {
    const acts = Array.from({ length: 25 }, (_, i) =>
      mk({
        run_id: i + 1,
        start_date_local: `2024-01-${String((i % 28) + 1).padStart(2, '0')} 08:00:00`,
      })
    );
    expect(dailyActivities(acts).length).toBe(20);
  });
  it('空数组 → 空', () => {
    expect(dailyActivities([])).toEqual([]);
  });
});

describe('streakStats', () => {
  // 输入是「当月每日里程」数组(day 从 1 连续到当月天数)，0 表示当天没跑
  it('连跑与间隔各取最长', () => {
    // 1,2,3 跑 → 连 3;4,5,6,7 断 → 隔 4;8 跑;9 断;10 跑
    const days = [
      { day: 1, km: 5 },
      { day: 2, km: 6 },
      { day: 3, km: 7 },
      { day: 4, km: 0 },
      { day: 5, km: 0 },
      { day: 6, km: 0 },
      { day: 7, km: 0 },
      { day: 8, km: 8 },
      { day: 9, km: 0 },
      { day: 10, km: 9 },
    ];
    expect(streakStats(days)).toEqual({ longestRun: 3, longestGap: 4 });
  });

  it('整月每天都跑 → 连跑=天数，间隔=0', () => {
    const days = Array.from({ length: 30 }, (_, i) => ({ day: i + 1, km: 5 }));
    expect(streakStats(days)).toEqual({ longestRun: 30, longestGap: 0 });
  });

  it('整月一次没跑 → 连跑=0，间隔=天数', () => {
    const days = Array.from({ length: 31 }, (_, i) => ({ day: i + 1, km: 0 }));
    expect(streakStats(days)).toEqual({ longestRun: 0, longestGap: 31 });
  });

  it('月首月尾的连续段也要计入(不因边界截断)', () => {
    const days = [
      { day: 1, km: 5 },
      { day: 2, km: 5 },
      { day: 3, km: 0 },
      { day: 4, km: 5 },
      { day: 5, km: 5 },
      { day: 6, km: 5 },
    ];
    // 月尾 3 连 > 月首 2 连
    expect(streakStats(days)).toEqual({ longestRun: 3, longestGap: 1 });
  });

  it('空数组 → 全 0', () => {
    expect(streakStats([])).toEqual({ longestRun: 0, longestGap: 0 });
  });
});

describe('monthlyLog', () => {
  it('按月分组，累加距离/时长，记录最长单次', () => {
    const acts = [
      mk({
        distance: 5000,
        moving_time: '0:25:00',
        start_date_local: '2024-03-05 08:00:00',
      }),
      mk({
        distance: 10000,
        moving_time: '0:50:00',
        start_date_local: '2024-03-15 08:00:00',
      }),
    ];
    const result = monthlyLog(acts, 1);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      month: '2024-03',
      distanceKm: 15,
      maxDistanceKm: 10,
      totalSeconds: 4500,
    });
  });
  it('dailyChartValues 覆盖当月所有天数，未跑的天为 0', () => {
    const acts = [
      mk({ distance: 5000, start_date_local: '2024-02-10 08:00:00' }),
    ];
    const result = monthlyLog(acts, 1);
    expect(result[0].dailyChartValues).toHaveLength(29); // 2024 是闰年
    const day10 = result[0].dailyChartValues.find((d) => d.day === 10);
    expect(day10?.km).toBe(5);
    const day1 = result[0].dailyChartValues.find((d) => d.day === 1);
    expect(day1?.km).toBe(0);
  });
  it('只取最新 N 个月，按时间升序排列', () => {
    const acts = [
      mk({ distance: 1000, start_date_local: '2024-01-01 08:00:00' }),
      mk({ distance: 1000, start_date_local: '2024-02-01 08:00:00' }),
      mk({ distance: 1000, start_date_local: '2024-03-01 08:00:00' }),
    ];
    const result = monthlyLog(acts, 2);
    expect(result.map((m) => m.month)).toEqual(['2024-02', '2024-03']);
  });
  it('每月带上一月里程(prevMonthKm),最早一月为 null', () => {
    const acts = [
      mk({ start_date_local: '2024-01-10 08:00:00', distance: 10000 }),
      mk({ start_date_local: '2024-02-10 08:00:00', distance: 20000 }),
      mk({ start_date_local: '2024-03-10 08:00:00', distance: 30000 }),
    ];
    const result = monthlyLog(acts, 3); // 升序返回
    expect(result.map((m) => m.month)).toEqual([
      '2024-01',
      '2024-02',
      '2024-03',
    ]);
    expect(result[0].prevMonthKm).toBeNull();
    expect(result[1].prevMonthKm).toBe(10);
    expect(result[2].prevMonthKm).toBe(20);
  });

  const runOn = (date: string, km: number, type = 'Run') =>
    mk({ type, distance: km * 1000, start_date_local: `${date} 08:00:00` });

  it('最新月 → 上月只累计到同一天;往月 → 上月全月', () => {
    const acts = [
      runOn('2026-06-30', 40),
      runOn('2026-07-15', 7),
      runOn('2026-07-16', 50),
      runOn('2026-08-15', 9),
    ];
    const [, jul, aug] = monthlyLog(acts);
    expect(jul).toMatchObject({ prevMonthKm: 40, prevSamePeriod: false });
    expect(aug).toMatchObject({ prevMonthKm: 7, prevSamePeriod: true });
  });

  it('最新月为 1 月 → 与去年 12 月同期比', () => {
    const acts = [
      runOn('2025-12-10', 6),
      runOn('2025-12-11', 50),
      runOn('2026-01-10', 4),
    ];
    expect(monthlyLog(acts)[1].prevMonthKm).toBe(6);
  });

  it('上月天数不足 → 取上月整月,闰年含 2 月 29 日', () => {
    const acts = [
      runOn('2024-02-29', 3),
      runOn('2024-03-01', 7),
      runOn('2024-03-31', 8),
    ];
    expect(monthlyLog(acts)[1].prevMonthKm).toBe(3);
  });

  it('上月同期没跑 → 0,不拿更早的月份顶上', () => {
    const acts = [runOn('2026-05-01', 9), runOn('2026-07-15', 5)];
    expect(monthlyLog(acts)[1].prevMonthKm).toBe(0);
  });

  it('只显示一个月时,最新月仍能取到上月同期', () => {
    const acts = [runOn('2026-06-01', 9), runOn('2026-07-15', 5)];
    expect(monthlyLog(acts, 1)[0].prevMonthKm).toBe(9);
  });

  it('锚点已进入下个月(只骑了车) → 最后一个跑步月按全月比', () => {
    const acts = [
      runOn('2026-06-05', 3),
      runOn('2026-06-28', 4),
      runOn('2026-07-10', 5),
      runOn('2026-08-02', 30, 'cycling'),
    ];
    expect(monthlyLog(acts)[1]).toMatchObject({
      month: '2026-07',
      prevMonthKm: 7,
      prevSamePeriod: false,
    });
  });

  it('空数组 → 空', () => {
    expect(monthlyLog([])).toEqual([]);
  });
});

describe('yearlyLog', () => {
  it('按年分组，monthlyChartValues 覆盖 12 个月', () => {
    const acts = [
      mk({ distance: 5000, start_date_local: '2024-03-01 08:00:00' }),
      mk({ distance: 8000, start_date_local: '2024-06-01 08:00:00' }),
    ];
    const result = yearlyLog(acts);
    expect(result).toHaveLength(1);
    expect(result[0].year).toBe(2024);
    expect(result[0].distanceKm).toBe(13);
    expect(result[0].monthlyChartValues).toHaveLength(12);
    expect(result[0].monthlyChartValues.find((m) => m.month === 3)?.km).toBe(5);
  });
  it('年度 PB 只统计该年内数据，不跨年比较', () => {
    const acts = [
      mk({
        run_id: 1,
        distance: 21097,
        moving_time: '1:50:00',
        start_date_local: '2024-05-01 08:00:00',
      }),
      mk({
        run_id: 2,
        distance: 21097,
        moving_time: '1:40:00',
        start_date_local: '2025-05-01 08:00:00',
      }),
    ];
    const result = yearlyLog(acts);
    const y2024 = result.find((y) => y.year === 2024)!;
    // 2024 年最好成绩应是本年内 1:50:00 那条，而非跨年最快的 2025 年 1:40:00
    expect(y2024.personalRecords.find((p) => p.key === 'half')?.seconds).toBe(
      6600
    );
  });
  it('空数组 → 空', () => {
    expect(yearlyLog([])).toEqual([]);
  });
});

describe('lifetimeLog', () => {
  it('累计里程/次数', () => {
    const acts = [
      mk({ distance: 5000, start_date_local: '2024-01-01 08:00:00' }),
      mk({ distance: 8000, start_date_local: '2025-01-01 08:00:00' }),
    ];
    const result = lifetimeLog(acts);
    expect(result.distanceKm).toBe(13);
    expect(result.count).toBe(2);
  });
  it('空数组 → 全 0', () => {
    const result = lifetimeLog([]);
    expect(result.distanceKm).toBe(0);
    expect(result.count).toBe(0);
  });
});

describe('fastestSplitWindow', () => {
  it('单窗口(windowSize=1)取任意一次跑步里最快单公里', () => {
    const acts = [
      mk({
        run_id: 1,
        split_paces: [
          { km: 1, pace_seconds: 300 },
          { km: 2, pace_seconds: 280 },
          { km: 3, pace_seconds: 320 },
        ],
      }),
    ];
    const result = fastestSplitWindow(acts, 1);
    expect(result?.seconds).toBe(280);
    expect(result?.activity.run_id).toBe(1);
  });
  it('多公里窗口(windowSize=2)取连续2公里配速总和最小的窗口', () => {
    const acts = [
      mk({
        split_paces: [
          { km: 1, pace_seconds: 300 },
          { km: 2, pace_seconds: 280 },
          { km: 3, pace_seconds: 290 },
        ],
      }),
    ];
    // 窗口1: km1+km2=580; 窗口2: km2+km3=570 → 更快
    expect(fastestSplitWindow(acts, 2)?.seconds).toBe(570);
  });
  it('跨多次活动取全局最快', () => {
    const acts = [
      mk({
        run_id: 1,
        split_paces: [{ km: 1, pace_seconds: 300 }],
      }),
      mk({
        run_id: 2,
        split_paces: [{ km: 1, pace_seconds: 250 }],
      }),
    ];
    const result = fastestSplitWindow(acts, 1);
    expect(result?.seconds).toBe(250);
    expect(result?.activity.run_id).toBe(2);
  });
  it('split_paces 长度不足窗口大小时跳过该活动', () => {
    const acts = [mk({ split_paces: [{ km: 1, pace_seconds: 300 }] })];
    expect(fastestSplitWindow(acts, 5)).toBeNull();
  });
  it('无 split_paces 或空数组 → null', () => {
    expect(fastestSplitWindow([mk({ split_paces: null })], 1)).toBeNull();
    expect(fastestSplitWindow([], 1)).toBeNull();
  });
  it('排除非 Run 类型', () => {
    const acts = [
      mk({ type: 'cycling', split_paces: [{ km: 1, pace_seconds: 100 }] }),
    ];
    expect(fastestSplitWindow(acts, 1)).toBeNull();
  });
});

describe('matchingRaceDistance', () => {
  it('非对称容差: 下限0.985/上限1.05', () => {
    const target = 21097.5; // 半马
    const acts = [
      mk({
        run_id: 1,
        distance: target * 0.985, // 恰好下限，应命中
        moving_time: '1:50:00',
      }),
    ];
    expect(matchingRaceDistance(acts, target)?.activity.run_id).toBe(1);
  });
  it('低于下限不命中', () => {
    const target = 21097.5;
    const acts = [mk({ distance: target * 0.98 })];
    expect(matchingRaceDistance(acts, target)).toBeNull();
  });
  it('高于上限不命中', () => {
    const target = 21097.5;
    const acts = [mk({ distance: target * 1.06 })];
    expect(matchingRaceDistance(acts, target)).toBeNull();
  });
  it('多条命中时取用时最短的一条', () => {
    const target = 21097.5;
    const acts = [
      mk({ run_id: 1, distance: target, moving_time: '2:00:00' }),
      mk({ run_id: 2, distance: target, moving_time: '1:50:00' }),
    ];
    expect(matchingRaceDistance(acts, target)?.activity.run_id).toBe(2);
  });
});

describe('trainingLogPersonalRecords', () => {
  it('产出 1k/5k/10k(滑动窗口)+半马/全马(容差匹配) 5 档', () => {
    const acts = [
      mk({
        run_id: 1,
        split_paces: Array.from({ length: 10 }, (_, i) => ({
          km: i + 1,
          pace_seconds: 300,
        })),
      }),
      mk({ run_id: 2, distance: 21097.5, moving_time: '1:50:00' }),
      mk({ run_id: 3, distance: 42195, moving_time: '3:50:00' }),
    ];
    const result = trainingLogPersonalRecords(acts);
    expect(result.map((r) => r.key)).toEqual([
      '1k',
      '5k',
      '10k',
      'half',
      'full',
    ]);
  });
  it('数据不足时该档缺省，不报错', () => {
    const result = trainingLogPersonalRecords([mk({ split_paces: null })]);
    expect(result).toEqual([]);
  });
});

describe('yearlyLog 周脉冲与年度补充维度', () => {
  it('weekPulse 按自然周累计里程', () => {
    // 2024-01-01 是周一:01-03 在第 1 周,01-10 在第 2 周
    const [y] = yearlyLog([
      mk({ run_id: 1, distance: 5000, start_date_local: '2024-01-03 08:00:00' }),
      mk({ run_id: 2, distance: 3000, start_date_local: '2024-01-04 08:00:00' }),
      mk({ run_id: 3, distance: 7000, start_date_local: '2024-01-10 08:00:00' }),
    ]);
    expect(y.weekPulse).toHaveLength(53);
    expect(y.weekPulse[0]).toBe(8); // 5km + 3km 同属第 1 周
    expect(y.weekPulse[1]).toBe(7);
    expect(y.weekPulse.slice(2).every((v) => v === 0)).toBe(true);
  });

  it('activeWeeks 只数有跑动的周,同周多次不重复计', () => {
    const [y] = yearlyLog([
      mk({ run_id: 1, start_date_local: '2024-01-03 08:00:00' }),
      mk({ run_id: 2, start_date_local: '2024-01-04 08:00:00' }),
      mk({ run_id: 3, start_date_local: '2024-01-10 08:00:00' }),
    ]);
    expect(y.activeWeeks).toBe(2);
  });

  it('longestStreakDays 取连续自然日的最长段', () => {
    const [y] = yearlyLog([
      mk({ run_id: 1, start_date_local: '2024-03-01 08:00:00' }),
      mk({ run_id: 2, start_date_local: '2024-03-02 08:00:00' }),
      mk({ run_id: 3, start_date_local: '2024-03-03 08:00:00' }),
      mk({ run_id: 4, start_date_local: '2024-03-10 08:00:00' }), // 断档后重新开始
    ]);
    expect(y.longestStreakDays).toBe(3);
  });

  it('跨 ISO 年的年初与年末各归各位,不串到脉冲条另一头', () => {
    // 2024-12-30 属于 ISO 2025-W1,2027-01-01 属于 ISO 2026-W53
    const [y2024] = yearlyLog([
      mk({ run_id: 1, distance: 5000, start_date_local: '2024-01-01 08:00:00' }),
      mk({ run_id: 2, distance: 7000, start_date_local: '2024-12-30 08:00:00' }),
    ]);
    expect(y2024.weekPulse[0]).toBe(5);
    expect(y2024.weekPulse[y2024.weekPulse.length - 1]).toBe(7);
    expect(y2024.activeWeeks).toBe(2);

    const [y2027] = yearlyLog([
      mk({ run_id: 3, distance: 5000, start_date_local: '2027-01-01 08:00:00' }),
      mk({ run_id: 4, distance: 7000, start_date_local: '2027-01-04 08:00:00' }),
    ]);
    expect(y2027.weekPulse.slice(0, 2)).toEqual([5, 7]);
  });

  it('横跨 54 个自然周的年份不丢最后一周', () => {
    // 2012 是闰年且 1 月 1 日为周日,12 月 31 日落在第 54 周
    const [y] = yearlyLog([
      mk({ run_id: 1, distance: 5000, start_date_local: '2012-01-01 08:00:00' }),
      mk({ run_id: 2, distance: 7000, start_date_local: '2012-12-31 08:00:00' }),
    ]);
    expect(y.weekPulse).toHaveLength(54);
    expect(y.weekPulse[53]).toBe(7);
  });

  it('longestStreakDays 不受夏令时切换影响', () => {
    vi.stubEnv('TZ', 'America/New_York');
    try {
      // 确认时区真的生效:2024-03-10 当天只有 23 小时
      const dayMs =
        new Date('2024-03-11T00:00:00').getTime() -
        new Date('2024-03-10T00:00:00').getTime();
      expect(dayMs).toBe(23 * 3_600_000);

      const [y] = yearlyLog(
        ['09', '10', '11', '12'].map((d, i) =>
          mk({ run_id: i + 1, start_date_local: `2024-03-${d} 08:00:00` })
        )
      );
      expect(y.longestStreakDays).toBe(4);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('prev 同比:里程差、配速秒差(负=更快)', () => {
    const years = yearlyLog([
      mk({ run_id: 1, distance: 10000, moving_time: '1:00:00', start_date_local: '2024-05-01 08:00:00' }),
      mk({ run_id: 2, distance: 20000, moving_time: '1:40:00', start_date_local: '2025-05-01 08:00:00' }),
    ]);
    const y2025 = years.find((y) => y.year === 2025)!;
    expect(years.find((y) => y.year === 2024)!.prev).toBeNull();
    expect(y2025.prev?.year).toBe(2024);
    expect(y2025.prev?.distanceKmDelta).toBe(10);
    // 2024 = 6:00/km(360s), 2025 = 5:00/km(300s) → 快 60s
    expect(y2025.prev?.avgPaceSecDelta).toBe(-60);
  });

  it('当前年 → 里程与配速只比去年同期,PB 仍比去年全年最好', () => {
    const half = (id: number, date: string, time: string) =>
      mk({
        run_id: id,
        distance: 21100,
        moving_time: time,
        start_date_local: `${date} 08:00:00`,
      });
    const years = yearlyLog([
      half(1, '2025-03-01', '2:00:00'),
      half(2, '2025-12-01', '1:45:00'),
      half(3, '2026-06-15', '1:50:00'),
    ]);
    const y2026 = years.find((y) => y.year === 2026)!;
    expect(y2026.inProgress).toBe(true);
    expect(years.find((y) => y.year === 2025)!.inProgress).toBe(false);
    expect(y2026.prev?.distanceKmDelta).toBe(0);
    expect(y2026.prev?.avgPaceSecDelta).toBe(-28);
    expect(y2026.prev?.prBySecondsDelta.get('half')).toBe(300);
  });

  it('当前年为闰年且锚点是 2 月 29 日 → 平年截到 2 月 28 日', () => {
    const years = yearlyLog([
      mk({ distance: 40000, start_date_local: '2023-02-28 08:00:00' }),
      mk({ distance: 90000, start_date_local: '2023-03-01 08:00:00' }),
      mk({ distance: 50000, start_date_local: '2024-02-29 08:00:00' }),
    ]);
    const prev = years.find((y) => y.year === 2024)!.prev;
    expect(prev?.distanceKmDelta).toBe(10);
    expect(prev?.distanceRatio).toBe(0.25);
  });

  it('去年同期没跑 → 里程与配速无可比基数', () => {
    const years = yearlyLog([
      mk({ distance: 40000, start_date_local: '2025-12-01 08:00:00' }),
      mk({ distance: 50000, start_date_local: '2026-06-15 08:00:00' }),
    ]);
    expect(years.find((y) => y.year === 2026)!.prev).toMatchObject({
      distanceKmDelta: null,
      distanceRatio: null,
      avgPaceSecDelta: null,
    });
  });

  it('里程比例的低基数限制只管当前年,且恰好 30km 时可用', () => {
    const ratioOf = (year: number, latest: string) =>
      yearlyLog([
        mk({ distance: 10000, start_date_local: '2024-02-01 08:00:00' }),
        mk({ distance: 30000, start_date_local: '2025-02-01 08:00:00' }),
        mk({ distance: 60000, start_date_local: `${latest} 08:00:00` }),
      ]).find((y) => y.year === year)!.prev?.distanceRatio;
    expect(ratioOf(2025, '2026-02-01')).toBe(2); // 往年基数 10km
    expect(ratioOf(2026, '2026-02-01')).toBe(1); // 同期基数 30km
  });

  it('次年只有骑行 → 上一年已过完,按全年比', () => {
    const y2025 = yearlyLog([
      mk({ distance: 40000, start_date_local: '2024-03-01 08:00:00' }),
      mk({ distance: 40000, start_date_local: '2024-12-01 08:00:00' }),
      mk({ distance: 60000, start_date_local: '2025-06-15 08:00:00' }),
      mk({ type: 'cycling', start_date_local: '2026-01-02 08:00:00' }),
    ]).find((y) => y.year === 2025)!;
    expect(y2025.inProgress).toBe(false);
    expect(y2025.prev?.distanceKmDelta).toBe(-20);
  });

  it('elevationGainM 累加,缺失爬升按 0 计', () => {
    const [y] = yearlyLog([
      mk({ run_id: 1, elevation_gain: 120, start_date_local: '2024-05-01 08:00:00' }),
      mk({ run_id: 2, elevation_gain: null, start_date_local: '2024-05-02 08:00:00' }),
      mk({ run_id: 3, elevation_gain: 80, start_date_local: '2024-05-03 08:00:00' }),
    ]);
    expect(y.elevationGainM).toBe(200);
  });
});

describe('还没到的日子从哪天算起', () => {
  const on = (date: string, type = 'Run') =>
    mk({ type, distance: 5000, start_date_local: `${date} 08:00:00` });

  it('最新月到最近一次活动那天为止，之前的月是整月', () => {
    const [nov, dec] = monthlyLog([on('2026-11-08'), on('2026-12-23')], 2);
    expect(nov.throughDay).toBe(30);
    expect(dec.throughDay).toBe(23);
  });

  it('之后只骑了车，日子也算过去了', () => {
    const [dec] = monthlyLog(
      [on('2026-12-23'), on('2026-12-30', 'cycling')],
      1
    );
    expect(dec.throughDay).toBe(30);
  });

  it('最新年到当周为止，往年是整年', () => {
    const logs = yearlyLog([on('2025-12-31'), on('2026-01-14')]);
    const y2025 = logs.find((y) => y.year === 2025)!;
    const y2026 = logs.find((y) => y.year === 2026)!;
    expect(y2025.throughWeek).toBe(y2025.weekPulse.length);
    expect(y2026.throughWeek).toBe(3); // 1 月 14 日在第 3 个自然周
  });
});

describe('PB 的成绩距离', () => {
  it('分段成绩按分段距离算配速，不按整次跑步的距离', () => {
    const long = mk({
      distance: 42700,
      split_paces: Array.from({ length: 42 }, (_, i) => ({
        km: i + 1,
        pace_seconds: 300,
      })),
    });
    const five = trainingLogPersonalRecords([long]).find(
      (pb) => pb.key === '5k'
    )!;
    expect(five.seconds / (five.meters / 1000)).toBe(300);
  });
});
