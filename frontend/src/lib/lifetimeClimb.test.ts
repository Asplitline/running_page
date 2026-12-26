import { describe, expect, it } from 'vitest';
import type { Activity } from '@/data/types';
import { activities as realActivities } from '@/data/activities';
import {
  hasTitleSpace,
  kmAt,
  lifetimeClimb,
  thousandsText,
} from './lifetimeClimb';
import { timelineEvents } from './timeline';

const run = (date: string, km: number, type = 'Run'): Activity =>
  ({
    run_id: Number(date.replace(/-/g, '')),
    type,
    distance: km * 1000,
    moving_time: '1:00:00',
    start_date_local: `${date} 08:00:00`,
  }) as Activity;

describe('lifetimeClimb', () => {
  it('没有跑步 → null', () => {
    expect(lifetimeClimb([])).toBeNull();
    expect(lifetimeClimb([run('2025-01-01', 20, 'cycling')])).toBeNull();
  });

  it('从首月 1 日画到锚点日，累计按时间先后，不受输入顺序影响', () => {
    const climb = lifetimeClimb([run('2025-02-10', 8), run('2025-01-05', 5)])!;
    expect(climb.points).toEqual([
      { day: 4, km: 5 },
      { day: 40, km: 13 },
    ]);
    expect(climb.span).toBe(41);
  });

  it('没跑的月份也占位，跨年后按年分别合计', () => {
    const climb = lifetimeClimb([run('2024-11-20', 10), run('2025-01-10', 6)])!;
    expect(climb.months.map((m) => [m.month, m.km, m.totalKm])).toEqual([
      ['2024-11', 10, 10],
      ['2024-12', 0, 10],
      ['2025-01', 6, 16],
    ]);
    expect(climb.years).toEqual([
      { year: 2024, startDay: 0, km: 10 },
      { year: 2025, startDay: 61, km: 6 },
    ]);
  });

  it('最后只骑了车，时间轴也走到那天', () => {
    const climb = lifetimeClimb([
      run('2025-01-05', 5),
      run('2025-01-20', 30, 'cycling'),
    ])!;
    expect(climb.span).toBe(20);
    expect(climb.points).toHaveLength(1);
  });

  it('一次跑步可以同时跨过几个里程碑', () => {
    const climb = lifetimeClimb([run('2025-01-01', 1200)])!;
    expect(climb.milestones.map((m) => m.km)).toEqual([500, 1000]);
  });

  it('每个 1000 公里的天数从上一个达成日算起', () => {
    const climb = lifetimeClimb([
      run('2025-01-01', 1),
      run('2025-01-31', 1000),
      run('2025-02-10', 1000),
    ])!;
    expect(climb.thousands).toEqual([30, 10]);
  });

  it('里程碑日期和「里程碑」页一致 (真实数据)', () => {
    const onTimeline = new Map(
      timelineEvents(realActivities)
        .filter((e) => e.kind === 'milestone')
        .map((e) => [e.km, e.date])
    );
    const { milestones } = lifetimeClimb(realActivities)!;
    expect(milestones.length).toBeGreaterThan(0);
    for (const m of milestones) expect(onTimeline.get(m.km)).toBe(m.date);
  });
});

describe('kmAt / hasTitleSpace', () => {
  it('只算当天之前跑的', () => {
    const { points } = lifetimeClimb([
      run('2025-01-05', 5),
      run('2025-01-10', 7),
    ])!;
    expect([4, 5, 10].map((d) => kmAt(points, d))).toEqual([0, 5, 12]);
  });

  it('一开始就跑很多 → 标题不能压在图上；后面才跑多 → 可以', () => {
    const early = lifetimeClimb([run('2025-01-02', 90), run('2025-06-30', 10)]);
    const late = lifetimeClimb([run('2025-01-02', 10), run('2025-06-30', 90)]);
    expect(hasTitleSpace(early!)).toBe(false);
    expect(hasTitleSpace(late!)).toBe(true);
  });
});

describe('thousandsText', () => {
  it.each([
    [[], ''],
    [[427], '第 1 个 1,000 公里用了 427 天。'],
    [[427, 335], '第 2 个 1,000 公里用了 335 天，比上一个快了 92 天。'],
    [[300, 310], '第 2 个 1,000 公里用了 310 天，比上一个慢了 10 天。'],
    [[300, 300], '第 2 个 1,000 公里用了 300 天，和上一个一样。'],
  ])('%j → %s', (days, text) => {
    expect(thousandsText(days)).toBe(text);
  });
});
