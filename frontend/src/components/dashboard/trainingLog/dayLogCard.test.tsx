import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { Activity } from '@/data/types';
import { TooltipProvider } from '@/components/ui/Tooltip';
import { DayLogCard } from './DayLogCard';

// 12 公里，每页 5 行，共 3 页
const RUN = {
  run_id: 7,
  name: '晨跑',
  distance: 12000,
  moving_time: '1:00:00',
  type: 'Run',
  start_date_local: '2025-06-01 07:00:00',
  average_speed: 3.3,
  split_paces: Array.from({ length: 12 }, (_, i) => ({
    km: i + 1,
    pace_seconds: 300 + i,
  })),
} as Activity;

const Probe = () => <output data-testid="url">{useLocation().pathname}</output>;

const renderCard = (activity: Activity = RUN) =>
  render(
    <MemoryRouter>
      <TooltipProvider>
        <Probe />
        <DayLogCard activity={activity} />
      </TooltipProvider>
    </MemoryRouter>
  );

const url = () => screen.getByTestId('url').textContent;

describe('DayLogCard', () => {
  it('分段翻页按钮不在链接里，点了只翻页', () => {
    renderCard();
    const next = screen.getByLabelText('下一页分段');
    // 链接里的按钮会触发浏览器原生跳转，整页刷新到详情
    expect(next.closest('a')).toBeNull();

    fireEvent.click(next);
    expect(screen.getByText('6K')).toBeDefined();
    expect(screen.queryByText('1K')).toBeNull();
    expect(screen.getByText('2 / 3')).toBeDefined();
    expect(url()).toBe('/');

    fireEvent.click(screen.getByLabelText('上一页分段'));
    expect(screen.getByText('1K')).toBeDefined();
  });

  it('点标题或分段表格的行都进详情', () => {
    const { unmount } = renderCard();
    fireEvent.click(screen.getByText('晨跑'));
    expect(url()).toBe('/runs/7');
    unmount();

    renderCard();
    fireEvent.click(screen.getByText('3K'));
    expect(url()).toBe('/runs/7');
  });

  it.each([
    ['刚好一页', RUN.split_paces!.slice(0, 5)],
    ['没有分段', null],
  ])('%s时不出翻页按钮', (_, split_paces) => {
    renderCard({ ...RUN, split_paces });
    expect(screen.queryByRole('button')).toBeNull();
    fireEvent.click(screen.getByText('晨跑'));
    expect(url()).toBe('/runs/7');
  });
});
