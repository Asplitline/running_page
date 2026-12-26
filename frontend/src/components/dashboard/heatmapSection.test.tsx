import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { Activity } from '@/data/types';
import { TooltipProvider } from '@/components/ui/Tooltip';
import HeatmapSection from './HeatmapSection';

const mk = (
  run_id: number,
  start_date_local: string,
  distance: number,
  type = 'Run'
): Activity => ({ run_id, start_date_local, distance, type }) as Activity;

// 整年 365 格都带提示，getByRole 要逐个算样式，在 jsdom 里很慢，改用名称和 data-day 查找
const HEAVY_RENDER_MS = 20_000;

const ACTS = [
  mk(1, '2025-03-20 07:00:00', 5000),
  mk(2, '2026-03-02 07:00:00', 8000),
  mk(3, '2026-03-04 07:05:00', 5200),
  mk(4, '2026-03-04 19:30:00', 10000),
  mk(5, '2026-03-05 07:00:00', 30000, 'cycling'),
];

const Location = () => {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
};

const renderAt = (url = '/') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <TooltipProvider>
        <HeatmapSection activities={ACTS} throughDate="2026-03-05" />
      </TooltipProvider>
      <Location />
    </MemoryRouter>
  );

const url = () => document.querySelector('output')?.textContent;
const dayCell = (date: string) =>
  document.querySelector<HTMLElement>(`[data-day="${date}"]`)!;

describe('HeatmapSection', { timeout: HEAVY_RENDER_MS }, () => {
  it('跑了一次的日子点了就进详情，骑行日不可点', () => {
    renderAt();
    const cell = screen.getByLabelText('2026年3月2日，8 公里');
    expect(cell.tagName).toBe('A');
    fireEvent.click(cell);
    expect(url()).toBe('/runs/2');
    expect(dayCell('2026-03-05')).toBeNull();
  });

  it('一天跑了多次时先列出来，Esc 收起并把焦点还给格子', () => {
    renderAt();
    const cell = screen.getByLabelText('2026年3月4日，2 次共 15.2 公里');
    expect(cell.tagName).toBe('BUTTON');
    fireEvent.click(cell);

    const picker = screen.getByLabelText('2026年3月4日跑了 2 次');
    const links = [...picker.querySelectorAll('a')];
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/runs/3',
      '/runs/4',
    ]);
    expect(document.activeElement).toBe(links[0]);

    fireEvent.keyDown(links[0], { key: 'Escape' });
    expect(screen.queryByLabelText('2026年3月4日跑了 2 次')).toBeNull();
    expect(document.activeElement).toBe(cell);
  });

  it('整张图只占一个 Tab 位，方向键在跑步日之间移动', () => {
    renderAt();
    const last = dayCell('2026-03-04');
    const prev = dayCell('2026-03-02');
    // 面板本身也不能占 Tab 位
    const tabStops = () => [
      ...document.querySelectorAll(
        '[role=tabpanel][tabindex="0"], [role=tabpanel] [tabindex="0"]'
      ),
    ];
    expect(tabStops()).toEqual([last]);

    act(() => last.focus());
    fireEvent.keyDown(last, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(prev);
    expect(tabStops()).toEqual([prev]);
  });

  it('切换年份后活跃天数、格子和 URL 一起变，往年不提"未来"', () => {
    renderAt();
    expect(screen.getByText('天活跃 · 2026')).toBeDefined();
    expect(screen.getByText('未来')).toBeDefined();

    fireEvent.mouseDown(screen.getByText('2025'), { button: 0 });
    expect(url()).toBe('/?year=2025');
    expect(screen.getByText('天活跃 · 2025').previousSibling?.textContent).toBe(
      '1'
    );
    expect(dayCell('2025-03-20').getAttribute('href')).toBe('/runs/1');
    expect(screen.queryByText('未来')).toBeNull();
  });
});
