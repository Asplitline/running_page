import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Activity, DailyMetric } from '@/data/types';
import HeroBanner from './HeroBanner';

const runOn = (date: string, km: number, time = '0:25:00'): Activity =>
  ({
    run_id: 1,
    name: 'test',
    distance: km * 1000,
    moving_time: time,
    type: 'Run',
    start_date_local: `${date} 08:00:00`,
    has_gps: false,
    average_heartrate: null,
  }) as Activity;

const renderHero = (
  activities: Activity[],
  metric: DailyMetric | null = null
) =>
  render(
    <MemoryRouter>
      <HeroBanner
        activities={activities}
        year={2026}
        tracks={0}
        metric={metric}
      />
    </MemoryRouter>
  );

describe('HeroBanner 同期对比', () => {
  it('当前年下降也显示，基数为去年同期而非全年', () => {
    const { container } = renderHero([
      runOn('2025-03-01', 100),
      runOn('2025-12-01', 100),
      runOn('2026-06-15', 80),
    ]);
    expect(container.textContent).toContain('↓20%较去年同期 100 km');
  });

  it('往年之间按全年比较', () => {
    const { container } = renderHero([
      runOn('2024-12-01', 100),
      runOn('2025-12-01', 150),
      runOn('2026-06-15', 80),
    ]);
    expect(container.textContent).toContain('↑50%较上年全年');
  });

  it('本月与上月同期比', () => {
    renderHero([
      runOn('2026-05-10', 40),
      runOn('2026-05-31', 40),
      runOn('2026-06-15', 60),
    ]);
    expect(screen.getByText('较上月同期 40 ↑50%')).toBeDefined();
  });

  it('同期基数低于 30km 时报里程差值，避免百分比失真', () => {
    renderHero([runOn('2026-05-01', 5), runOn('2026-06-02', 21)]);
    expect(screen.getByText('较上月同期 5 ↑16km')).toBeDefined();
  });

  it('没有可比基数时不显示对比', () => {
    const { container } = renderHero([runOn('2026-06-15', 80)]);
    expect(container.textContent).not.toContain('较');
  });

  it('变化不足 1% 显示持平', () => {
    const { container } = renderHero([
      runOn('2025-03-01', 1000),
      runOn('2026-06-15', 999),
    ]);
    expect(container.textContent).toContain('持平较去年同期');
  });
});

describe('HeroBanner 配速对比', () => {
  it('当前年变慢也显示，基数为去年同期而非全年', () => {
    const { container } = renderHero([
      runOn('2025-03-01', 10, '0:50:00'),
      runOn('2025-12-01', 10, '1:30:00'),
      runOn('2026-06-15', 10, '0:54:10'),
    ]);
    expect(container.textContent).toContain('配速 5:25 慢 25″');
    expect(screen.getByText('慢 25″').className).not.toContain('z2');
  });

  it('当前年变快', () => {
    const { container } = renderHero([
      runOn('2025-03-01', 10, '0:50:00'),
      runOn('2026-06-15', 10, '0:49:00'),
    ]);
    expect(container.textContent).toContain('配速 4:54 快 6″');
  });

  it('往年之间按全年比较', () => {
    const { container } = renderHero([
      runOn('2024-01-01', 10, '0:50:00'),
      runOn('2024-12-01', 10, '1:10:00'),
      runOn('2025-02-01', 10, '0:55:00'),
      runOn('2026-01-15', 10, '0:55:00'),
    ]);
    expect(container.textContent).toContain('配速 5:30 快 30″');
  });

  it('配速相同或今年没有时长时不显示配速对比', () => {
    const paceDelta = (time: string) => {
      const { container, unmount } = renderHero([
        runOn('2025-03-01', 10, '0:50:00'),
        runOn('2026-06-15', 10, time),
      ]);
      const text = container.textContent;
      unmount();
      return text;
    };
    expect(paceDelta('0:50:00')).not.toMatch(/[快慢] \d/);
    expect(paceDelta('')).not.toMatch(/[快慢] \d/);
  });

  it('去年同期没有跑步时不显示配速对比', () => {
    const { container } = renderHero([
      runOn('2025-12-01', 10, '0:50:00'),
      runOn('2026-06-15', 10, '0:55:00'),
    ]);
    expect(container.textContent).not.toMatch(/[快慢] \d/);
  });
});

describe('HeroBanner 连续打卡', () => {
  it('主数字是当前连续周数，最长周数与天数为次要信息', () => {
    // 前两周连续，空一周后只剩当前 1 周
    renderHero([
      runOn('2026-06-01', 5),
      runOn('2026-06-02', 5),
      runOn('2026-06-10', 5),
      runOn('2026-06-24', 5),
    ]);
    const cell = screen.getByText('当前连续 · 最长 2 周').parentElement;
    expect(cell?.textContent).toBe('1 周当前连续 · 最长 2 周按天最长连续 2 天');
  });
});

describe('HeroBanner 训练状态', () => {
  const withStatus = (label: string): DailyMetric => ({
    date: '2026-06-15',
    vo2max: null,
    vo2max_precise: null,
    training_status: 2,
    training_status_label: label,
    weekly_training_load: null,
  });

  it.each([
    ['UNPRODUCTIVE_2', '效率不佳'],
    ['PRODUCTIVE_10', '高效训练'],
    ['DETRAINING', '训练中断'],
  ])('%s 显示为佳明中文名称 %s', (label, text) => {
    renderHero([runOn('2026-06-15', 5)], withStatus(label));
    const cell = screen.getByText('训练状态').parentElement;
    expect(cell?.textContent).toBe(`${text}训练状态`);
  });

  it('不认识的状态不显示，避免露出原始值', () => {
    const { container } = renderHero(
      [runOn('2026-06-15', 5)],
      withStatus('SOMETHING_NEW_1')
    );
    expect(container.textContent).not.toContain('SOMETHING_NEW');
    expect(screen.queryByText('训练状态')).toBeNull();
  });
});
