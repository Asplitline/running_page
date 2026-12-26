import { fireEvent, render, screen } from '@testing-library/react';
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import RunDetail from './RunDetail';

// 用不存在的 id：返回链接与正常详情页是同一个组件，省去整页图表渲染
const DETAIL = '/runs/0';
const SOURCE = '/analysis?distance=10&year=2025&show=48';

const Probe = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="url">{pathname + search}</output>;
};

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Probe />
      <Routes>
        <Route path="/" element={<p>首页</p>} />
        <Route path="/analysis" element={<Link to={DETAIL}>进详情</Link>} />
        <Route path="/runs/:id" element={<RunDetail />} />
      </Routes>
    </MemoryRouter>
  );

const url = () => screen.getByTestId('url').textContent;

describe('详情页返回', () => {
  it('从列表点进来的回到带筛选的列表', () => {
    renderAt(SOURCE);
    fireEvent.click(screen.getByText('进详情'));
    expect(url()).toBe(DETAIL);

    fireEvent.click(screen.getByText('← 返回'));
    expect(url()).toBe(SOURCE);
  });

  it('直接打开详情链接的回首页', () => {
    renderAt(DETAIL);
    fireEvent.click(screen.getByText('← 返回'));
    expect(url()).toBe('/');
  });
});
