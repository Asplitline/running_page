import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { Activity } from '@/data/types';
import { TooltipProvider } from '@/components/ui/Tooltip';
import { parseAnalysisQuery, patchAnalysisQuery } from '@/lib/pageQuery';
import { runYears } from '@/lib/runArchive';
import { DayLogPanel } from './DayLogPanel';

// 2025 年 30 条，其中 2 条 21km；2024 年 1 条 5km
const mk = (run_id: number, date: string, distance: number): Activity =>
  ({
    run_id,
    name: `跑步 ${run_id}`,
    distance,
    moving_time: '0:30:00',
    type: 'Run',
    start_date_local: `${date} 07:00:00`,
    average_speed: 3,
  }) as Activity;

const ACTS = [
  ...Array.from({ length: 30 }, (_, i) =>
    mk(i + 1, `2025-06-${String(i + 1).padStart(2, '0')}`, i < 2 ? 21000 : 5000)
  ),
  mk(31, '2024-06-01', 5000),
];
const YEARS = runYears(ACTS);

const Harness = () => {
  const [params, setParams] = useState(new URLSearchParams());
  return (
    <MemoryRouter>
      <TooltipProvider>
        <DayLogPanel
          activities={ACTS}
          years={YEARS}
          query={parseAnalysisQuery(params, YEARS)}
          onFilter={(p) => setParams((prev) => patchAnalysisQuery(prev, p))}
          onShow={(show) =>
            setParams((prev) => patchAnalysisQuery(prev, { show }))
          }
        />
      </TooltipProvider>
    </MemoryRouter>
  );
};

const cards = () => [
  ...document.querySelectorAll<HTMLElement>('a[href^="/runs/"]'),
];

describe('DayLogPanel', () => {
  it('分批加载直到全部跑步都可点进详情，焦点落到第一张新卡片', () => {
    render(<Harness />);
    expect(cards()).toHaveLength(24);

    fireEvent.click(screen.getByText('再显示 7 次'));
    expect(new Set(cards().map((c) => c.getAttribute('href'))).size).toBe(31);
    expect(document.activeElement).toBe(cards()[24]);
    expect(screen.queryByText(/再显示/)).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('共 31 次');
  });

  it('按距离和年份筛选，按钮标出当前选项', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('20km+'));
    expect(cards().map((c) => c.getAttribute('href'))).toEqual([
      '/runs/2',
      '/runs/1',
    ]);
    expect(screen.getByText('20km+').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getAllByText('全部')[0]);
    fireEvent.click(screen.getByText('2024'));
    expect(cards().map((c) => c.getAttribute('href'))).toEqual(['/runs/31']);
  });

  it('重复点当前选项不会收起已展开的列表', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('再显示 7 次'));
    fireEvent.click(screen.getAllByText('全部')[0]);
    expect(cards()).toHaveLength(31);
  });

  it('没有匹配时说明原因，可一键清除筛选', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('20km+'));
    fireEvent.click(screen.getByText('2024'));
    expect(screen.getByText(/2024 年没有 20km\s*以上的跑步/)).toBeDefined();

    fireEvent.click(screen.getByText('清除筛选'));
    expect(cards()).toHaveLength(24);
  });
});
