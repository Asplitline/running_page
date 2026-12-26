// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { SplitDeviationChart } from './SplitDeviationChart';

afterEach(cleanup);

describe('SplitDeviationChart', () => {
  it('说出哪一公里最快、比平均快多少，并逐公里标配速', () => {
    render(<SplitDeviationChart splits={[331, 335, 310]} average={325.5} />);
    expect(
      screen.getByText('第 3 公里最快，5:10，比平均快 16 秒')
    ).toBeTruthy();
    for (const pace of ['5:31', '5:35', '5:10'])
      expect(screen.getByText(pace)).toBeTruthy();
  });

  it('长距离只标最快和最慢', () => {
    const splits = Array.from({ length: 42 }, (_, i) => 330 + i);
    render(<SplitDeviationChart splits={splits} average={350} />);
    expect(screen.getByText('5:30')).toBeTruthy();
    expect(screen.getByText('6:11')).toBeTruthy();
    expect(screen.queryByText('5:40')).toBeNull();
  });

  it('中途停过、整次配速比每公里都慢时，改用各公里的平均', () => {
    render(<SplitDeviationChart splits={[300, 320]} average={353} />);
    expect(screen.getByText(/这几公里的平均 5:10/)).toBeTruthy();
    expect(
      screen.getByText('第 1 公里最快，5:00，比平均快 10 秒')
    ).toBeTruthy();
  });

  it('每公里一样快时不硬说哪一公里最快', () => {
    render(<SplitDeviationChart splits={[330, 330]} average={330} />);
    expect(screen.getByText('每公里都是 5:30')).toBeTruthy();
  });
});
