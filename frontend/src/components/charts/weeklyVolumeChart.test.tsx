// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { WeeklyVolumeChart } from './WeeklyVolumeChart';

afterEach(cleanup);

const weeks = (...kms: number[]) =>
  kms.map((km, i) => ({ weekStart: `2026-12-${10 + i * 7}`, km }));

describe('WeeklyVolumeChart', () => {
  it('说出最近 7 天是哪几天、比平均多多少', () => {
    render(<WeeklyVolumeChart weeks={weeks(10, 20)} />);
    expect(screen.getByText(/12\/17 – 12\/23/)).toBeTruthy();
    expect(screen.getByText('比平均多 5 km')).toBeTruthy();
    expect(screen.getByText(/平均 15 km/)).toBeTruthy();
  });

  it('跑得少时说少了多少', () => {
    render(<WeeklyVolumeChart weeks={weeks(20, 10)} />);
    expect(screen.getByText('比平均少 5 km')).toBeTruthy();
  });

  it('没跑的那周图上留空，读屏仍会念「没跑」', () => {
    render(<WeeklyVolumeChart weeks={weeks(0, 10)} />);
    expect(screen.queryByText('没跑')).toBeNull();
    expect(screen.getByText(/12\/10 起的 7 天，\s*没跑/)).toBeTruthy();
  });

  it('最近一周没跑 → 结论也写「没跑」', () => {
    render(<WeeklyVolumeChart weeks={weeks(10, 0)} />);
    expect(screen.getByText('没跑')).toBeTruthy();
    expect(screen.getByText('比平均少 5 km')).toBeTruthy();
  });

  it('没有数据 → 空态', () => {
    render(<WeeklyVolumeChart weeks={[]} />);
    expect(screen.queryByText(/平均/)).toBeNull();
  });
});
