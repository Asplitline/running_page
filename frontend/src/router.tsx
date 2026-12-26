import {
  createBrowserRouter,
  Outlet,
  ScrollRestoration,
  type Location,
} from 'react-router-dom';
import Home from './pages/Home';
import RunDetail from './pages/RunDetail';
import Analysis from './pages/Analysis';
import StatusPage from './pages/StatusPage';

// 进新页面回到顶部，后退回到原来的滚动位置。
// 只改查询参数的跳转要自己带 preventScrollReset，否则点一下筛选就跳回页首
//
// 直接打开的页面 location.key 都是 'default'，按它存会让新开的链接套用上一个页面的位置，
// 所以这种情况改按网址存
const scrollKey = ({ key, pathname, search }: Location): string =>
  key === 'default' ? pathname + search : key;

const Root = () => (
  <>
    <Outlet />
    <ScrollRestoration getKey={scrollKey} />
  </>
);

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: (
      <StatusPage title="页面出错了" hint="刷新一下试试，或者先回首页。" />
    ),
    children: [
      { path: '/', element: <Home /> },
      { path: '/analysis', element: <Analysis /> },
      { path: '/runs/:id', element: <RunDetail /> },
      {
        path: '*',
        element: (
          <StatusPage
            title="没有这个页面"
            hint="地址可能输错了，或者这个页面已经不在了。"
          />
        ),
      },
    ],
  },
]);
