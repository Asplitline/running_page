import { fireEvent, render, screen } from '@testing-library/react';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/Tooltip';
import Analysis from './Analysis';

// 锁住页面状态与 URL、历史记录的接线；参数解析规则见 pageQuery.test.ts

vi.mock('@/data/activities', () => ({
  activities: Array.from({ length: 60 }, (_, i) => ({
    run_id: i + 1,
    name: `跑步 ${i + 1}`,
    distance: i < 30 ? 12000 : 5000,
    moving_time: '0:30:00',
    type: 'Run',
    start_date_local: `2025-0${(i % 6) + 1}-${String((i % 28) + 1).padStart(2, '0')} 07:00:00`,
    average_speed: 3,
  })),
}));

const Probe = () => {
  const { search } = useLocation();
  const navigate = useNavigate();
  return (
    <button data-testid="back" onClick={() => navigate(-1)}>
      {search}
    </button>
  );
};

const renderAt = (url: string) =>
  render(
    <TooltipProvider>
      <MemoryRouter initialEntries={['/', url]} initialIndex={1}>
        <Probe />
        <Routes>
          <Route path="/" element={<p>上一页</p>} />
          <Route path="/analysis" element={<Analysis />} />
        </Routes>
      </MemoryRouter>
    </TooltipProvider>
  );

const search = () => screen.getByTestId('back').textContent;
const back = () => fireEvent.click(screen.getByTestId('back'));
const status = () => screen.getByRole('status').textContent;

describe('分析页 URL 状态', { timeout: 20_000 }, () => {
  it('打开带参数的链接直接还原筛选', () => {
    renderAt('/analysis?distance=10&year=2025');
    expect(status()).toBe('共 30 次，已显示最近 24 次');
  });

  it('筛选后后退能还原', () => {
    renderAt('/analysis');
    fireEvent.click(screen.getByText('10km+'));
    expect(search()).toBe('?distance=10');

    back();
    expect(search()).toBe('');
    expect(status()).toBe('共 60 次，已显示最近 24 次');
  });

  it('加载更多写进 URL，但不增加后退步数', () => {
    renderAt('/analysis');
    fireEvent.click(screen.getByText('再显示 24 次'));
    expect(search()).toBe('?show=48');

    back();
    expect(screen.getByText('上一页')).toBeDefined();
  });
});
