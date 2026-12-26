import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { Activity } from '@/data/types';
import { TooltipProvider } from '@/components/ui/Tooltip';
import { lifetimeClimb } from '@/lib/lifetimeClimb';
import { lifetimeLog } from '@/lib/trainingLog';
import { TotalLogPanel } from './TotalLogPanel';

const run = (date: string, km: number): Activity =>
  ({
    run_id: Number(date.replace(/-/g, '')),
    type: 'Run',
    distance: km * 1000,
    moving_time: '1:00:00',
    start_date_local: `${date} 08:00:00`,
    split_paces: null,
  }) as Activity;

const renderPanel = (acts: Activity[]) =>
  render(
    <MemoryRouter>
      <TooltipProvider>
        <TotalLogPanel
          lifetime={lifetimeLog(acts)}
          climb={lifetimeClimb(acts)}
        />
      </TooltipProvider>
    </MemoryRouter>
  );

describe('TotalLogPanel', () => {
  it('没有跑步 → 空态', () => {
    renderPanel([]);
    expect(screen.getByText('暂无数据')).toBeTruthy();
  });

  it('只有一次跑步也能画出来', () => {
    renderPanel([run('2025-01-01', 8)]);
    expect(screen.getByRole('group').innerHTML).not.toContain('NaN');
  });

  it('手机上点一下就能看到那个月，手指抬起后读数还在', () => {
    renderPanel([run('2025-01-05', 5), run('2025-02-10', 8)]);
    const svg = screen.getByRole('group').querySelector('svg')!;
    // jsdom 没有 PointerEvent，直接用带坐标的 MouseEvent 代替
    fireEvent(
      svg,
      new MouseEvent('pointerdown', { bubbles: true, clientX: 10 })
    );
    fireEvent.pointerLeave(svg, { pointerType: 'touch' });
    expect(screen.getByText('2025-01')).toBeTruthy();
  });

  it('Alt + 方向键留给浏览器后退', () => {
    renderPanel([run('2025-01-05', 5)]);
    const notPrevented = fireEvent.keyDown(screen.getByRole('group'), {
      key: 'ArrowLeft',
      altKey: true,
    });
    expect(notPrevented).toBe(true);
    expect(screen.queryByText('当月 5 km')).toBeNull();
  });

  it('读屏能读到年度合计', () => {
    renderPanel([run('2025-01-05', 5)]);
    expect(screen.getByText(/2025 年跑了\s*5 km/)).toBeTruthy();
  });

  it('用方向键逐月查看，Esc 收起', () => {
    renderPanel([run('2025-01-05', 5), run('2025-02-10', 8)]);
    const chart = screen.getByRole('group');
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(screen.getByText('2025-02')).toBeTruthy();
    expect(screen.getByText('累计 13 km')).toBeTruthy();
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(screen.getByText('当月 5 km')).toBeTruthy();
    fireEvent.keyDown(chart, { key: 'Escape' });
    expect(screen.queryByText('当月 5 km')).toBeNull();
  });
});
