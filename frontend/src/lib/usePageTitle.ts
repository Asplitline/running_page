import { useEffect } from 'react';

const SITE_NAME = '跑步档案';

// 设置浏览器标签标题。首页不传，直接用站名
export const usePageTitle = (title?: string): void => {
  useEffect(() => {
    document.title = title ? `${title} · ${SITE_NAME}` : SITE_NAME;
  }, [title]);
};
