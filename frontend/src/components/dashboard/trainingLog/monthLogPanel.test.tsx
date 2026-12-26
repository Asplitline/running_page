import { render, screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/Tooltip';
import { MonthLogPanel } from './MonthLogPanel';
import type { MonthLog } from '@/lib/trainingLog';

// 月视图的环比文案契约:低基数月改报差值,避免百分比放大成无意义数字。

const mkMonth = (over: Partial<MonthLog>): MonthLog => ({
  month: '2026-06',
  distanceKm: 92.3,
  avgPaceSec: 359,
  maxDistanceKm: 15,
  totalSeconds: 33166,
  count: 9,
  dailyChartValues: Array.from({ length: 30 }, (_, i) => ({
    day: i + 1,
    km: i < 9 ? 10 : 0,
  })),
  prevMonthKm: null,
  prevSamePeriod: false,
  throughDay: 30,
  firstWeekday: 0,
  ...over,
});

const renderPanel = (months: MonthLog[]) =>
  render(
    <TooltipProvider>
      <MonthLogPanel months={months} />
    </TooltipProvider>
  );

describe('MonthLogPanel 环比文案', () => {
  it('上月基数低于 30km 时报里程差值,不报百分比', () => {
    renderPanel([mkMonth({ distanceKm: 92.3, prevMonthKm: 14.9 })]);
    expect(screen.getByText('+77.4km vs 上月')).toBeDefined();
    expect(screen.queryByText(/519%/)).toBeNull();
  });

  it('上月基数正常时报百分比', () => {
    renderPanel([mkMonth({ distanceKm: 119, prevMonthKm: 83.2 })]);
    expect(screen.getByText('+43% vs 上月')).toBeDefined();
  });

  it('里程下降时用减号', () => {
    renderPanel([mkMonth({ distanceKm: 83.2, prevMonthKm: 119 })]);
    expect(screen.getByText('−30% vs 上月')).toBeDefined();
  });

  it('未过完的月写明与上月同期比', () => {
    renderPanel([
      mkMonth({ distanceKm: 40.2, prevMonthKm: 65.2, prevSamePeriod: true }),
    ]);
    expect(screen.getByText('−38% vs 上月同期')).toBeDefined();
  });

  it('同期持平时写明口径', () => {
    renderPanel([
      mkMonth({ distanceKm: 65.2, prevMonthKm: 65.2, prevSamePeriod: true }),
    ]);
    expect(screen.getByText('与上月同期持平')).toBeDefined();
  });

  it('变化不足 1% 时显示持平,不显示 0%', () => {
    renderPanel([mkMonth({ distanceKm: 100.2, prevMonthKm: 100 })]);
    expect(screen.getByText('与上月持平')).toBeDefined();
  });

  it('上月同期没跑时不显示环比', () => {
    renderPanel([mkMonth({ prevMonthKm: 0, prevSamePeriod: true })]);
    expect(screen.queryByText(/上月/)).toBeNull();
  });

  it('最早一月无上月数据时不显示环比', () => {
    renderPanel([mkMonth({ prevMonthKm: null })]);
    expect(screen.queryByText(/vs 上月/)).toBeNull();
  });

  it('渲染节奏摘要', () => {
    renderPanel([mkMonth({ prevMonthKm: null })]);
    expect(screen.getByText(/最长连跑 9 天/)).toBeDefined();
    expect(screen.getByText(/最长间隔 21 天/)).toBeDefined();
  });

  it('还没到的日子不算间隔,格子标成未来', () => {
    renderPanel([mkMonth({ throughDay: 9 })]);
    expect(screen.queryByText(/最长间隔 21 天/)).toBeNull();
    const bgOf = (day: string) => screen.getByText(day).style.background;
    expect(bgOf('9')).not.toContain('heat-future');
    expect(bgOf('10')).toContain('heat-future');
    expect(bgOf('30')).toContain('heat-future');
  });

  it('空数据显示占位', () => {
    renderPanel([]);
    expect(screen.getByText('暂无数据')).toBeDefined();
  });
});
