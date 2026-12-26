import { describe, expect, it } from 'vitest';
import type { Activity } from '@/data/types';
import { yearlyLog } from './trainingLog';
import { yearStory } from './yearNarrative';

const runOn = (date: string, km: number, paceSec = 300): Activity =>
  ({
    run_id: 1,
    name: 'test',
    distance: km * 1000,
    moving_time: `0:0:${km * paceSec}`,
    type: 'Run',
    start_date_local: `${date} 08:00:00`,
    split_paces: null,
    elevation_gain: 0,
  }) as Activity;

const storyOf = (activities: Activity[], year: number) => {
  const log = yearlyLog(activities).find((y) => y.year === year);
  if (!log) throw new Error(`没有 ${year} 年的数据`);
  return yearStory(log, new Map());
};

describe('yearStory 当前年', () => {
  it('与去年同期比，不受去年剩余月份影响', () => {
    const story = storyOf(
      [
        runOn('2025-03-01', 100),
        runOn('2025-12-01', 900),
        runOn('2026-06-15', 140, 325),
      ],
      2026
    );
    expect(story.headline).toBe('跑量突破的一年');
    expect(story.body).toContain('至今跑了 1 次、140km，较 2025 同期多了 40km');
    expect(story.body).toContain('六月堆到至今最高的 140km');
    expect(story.body).not.toContain('全年');
    expect(story.record).toBe(
      '平均配速较 2025 同期慢了 25s/km，没有新的生涯纪录。'
    );
  });

  it('同期里程持平时写明口径', () => {
    const story = storyOf(
      [
        runOn('2025-03-01', 100),
        runOn('2025-12-01', 100),
        runOn('2026-06-15', 100),
      ],
      2026
    );
    expect(story.headline).toBe('稳定推进的一年');
    expect(story.body).toContain('与 2025 同期基本持平');
  });

  it('差值不足 0.5km → 写持平，而不是「多了 0km」', () => {
    const story = storyOf(
      [runOn('2025-03-01', 100), runOn('2026-06-15', 100.3)],
      2026
    );
    expect(story.body).toContain('与 2025 同期基本持平');
  });

  it('去年同期没跑 → 不出对比，也不下涨跌结论', () => {
    const story = storyOf(
      [runOn('2025-12-01', 100), runOn('2026-06-15', 50, 400)],
      2026
    );
    expect(story.headline).toBe('进行中的一年');
    expect(story.body).not.toContain('2025');
    expect(story.record).toBeNull();
  });

  it('去年同期不足 30km → 报差值，但不据此定性', () => {
    const story = storyOf(
      [
        runOn('2025-01-03', 5),
        runOn('2025-06-01', 500),
        runOn('2026-01-05', 15),
      ],
      2026
    );
    expect(story.headline).toBe('进行中的一年');
    expect(story.body).toContain('较 2025 同期多了 10km');
  });
});

describe('yearStory 往年', () => {
  it('按全年比较，文案不带同期', () => {
    const story = storyOf(
      [
        runOn('2024-03-01', 100),
        runOn('2024-12-01', 100),
        runOn('2025-02-01', 100, 310),
        runOn('2026-01-15', 50),
      ],
      2025
    );
    expect(story.headline).toBe('收缩调整的一年');
    expect(story.body).toContain('全年跑了 1 次、100km，较 2024 少了 100km');
    expect(story.body).toContain('二月堆到全年最高的 100km');
    expect(story.record).toBe(
      '平均配速较 2024 慢了 10s/km，没有新的生涯纪录。'
    );
  });

  it('最早一年没有对比', () => {
    const story = storyOf(
      [runOn('2025-02-01', 100), runOn('2026-01-15', 50)],
      2025
    );
    expect(story.headline).toBe('有记录以来的起点');
  });
});
