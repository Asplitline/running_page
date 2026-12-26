import { describe, expect, it } from 'vitest';
import { pickMilestones, yearLabels } from './climbLabels';

const slot = (year: number, x: number, text = '1,048 km') => ({
  year,
  x,
  lines: [text],
});

describe('yearLabels', () => {
  it('都放得下 → 全部靠左', () => {
    const labels = yearLabels([slot(2024, 0), slot(2025, 300)], 800);
    expect(labels.get(2024)).toEqual({ x: 0, anchor: 'start' });
    expect(labels.get(2025)).toEqual({ x: 308, anchor: 'start' });
  });

  it('新年刚开始几天 → 最新一年靠右对齐，不会被切掉', () => {
    const labels = yearLabels([slot(2026, 400), slot(2027, 792, '8 km')], 800);
    expect(labels.get(2027)).toEqual({ x: 800, anchor: 'end' });
    expect(labels.get(2026)?.anchor).toBe('start');
  });

  it('「2027 至今」比公里数宽时按它算', () => {
    const lines = ['2027 至今', '52 km'];
    const labels = yearLabels([{ year: 2027, x: 740, lines }], 800);
    expect(labels.get(2027)).toEqual({ x: 800, anchor: 'end' });
  });

  it('首年只有几天 → 让位给后一年', () => {
    const labels = yearLabels([slot(2024, 0), slot(2025, 20)], 300);
    expect([...labels.keys()]).toEqual([2025]);
  });
});

describe('pickMilestones', () => {
  const dots = (count: number, stepX: number, stepY: number) =>
    Array.from({ length: count }, (_, i) => ({
      km: (i + 1) * 500,
      x: (i + 1) * stepX,
      y: 300 - (i + 1) * stepY,
    }));

  it('够宽时每 500 公里都标', () => {
    expect(pickMilestones(dots(5, 200, 50), () => 80, 30)).toHaveLength(5);
  });

  it('左边放不下的那个不显示，后面的照常', () => {
    const picked = pickMilestones(dots(5, 50, 40), () => 80, 30);
    expect(picked.map((d) => d.km)).toEqual([1000, 1500, 2000, 2500]);
  });

  it('横向挤但上下错得开，也算放得下', () => {
    expect(pickMilestones(dots(5, 50, 40), () => 40, 30)).toHaveLength(5);
    expect(pickMilestones(dots(5, 50, 20), () => 60, 30)).not.toHaveLength(5);
  });

  it('挤在一起时换成更大的整数间隔', () => {
    const picked = pickMilestones(dots(24, 36, 12), () => 80, 30);
    expect(picked.map((d) => d.km)).toEqual([2500, 5000, 7500, 10000]);
  });
});
