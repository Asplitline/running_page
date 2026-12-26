import { Link } from 'react-router-dom';
import { usePageTitle } from '@/lib/usePageTitle';

// 地址不存在、页面出错时的整页提示。没有它，用户会看到路由库给开发者看的英文报错页。

interface Props {
  title: string;
  hint: string;
}

const StatusPage = ({ title, hint }: Props) => {
  usePageTitle(title);
  return (
    <main className="w-full px-6 py-16 sm:px-10 lg:px-16">
      <h1
        className="text-3xl font-extrabold tracking-tight"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {title}
      </h1>
      <p className="mt-3 text-sm text-[var(--color-ink-2)]">{hint}</p>
      <Link to="/" className="text-link mt-6">
        ← 回首页
      </Link>
    </main>
  );
};

export default StatusPage;
