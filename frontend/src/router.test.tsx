import { render, screen } from '@testing-library/react';
import { RouterProvider } from 'react-router-dom';
import { expect, it } from 'vitest';

it('没有的地址显示中文提示和回首页的链接', async () => {
  // router 在加载时就读地址，所以要先改地址再引入
  window.history.replaceState(null, '', '/nope');
  const { router } = await import('./router');
  render(<RouterProvider router={router} />);

  expect(screen.getByRole('heading', { name: '没有这个页面' })).toBeDefined();
  expect(
    screen.getByRole('link', { name: '← 回首页' }).getAttribute('href')
  ).toBe('/');
});
