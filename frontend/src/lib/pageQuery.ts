import { MIN_KM_OPTIONS, type RunFilter } from './runArchive';

// 页面状态与 URL 查询参数互转。
// 默认值不写进 URL；认不出的值一律回到默认，坏链接也能正常打开。

export const SECTIONS = ['log', 'timeline', 'deep'] as const;
export const LOG_VIEWS = ['day', 'month', 'year', 'total'] as const;
export type Section = (typeof SECTIONS)[number];
export type LogView = (typeof LOG_VIEWS)[number];

// 日视图每次多显示的条数。24 能被 2 列和 4 列整除，末行不留缺口
export const RUNS_PER_PAGE = 24;

export interface AnalysisQuery extends RunFilter {
  section: Section;
  view: LogView;
  show: number; // 日视图已展开的条数
}

// 只改查询参数时的跳转选项。
// preventScrollReset：点筛选不跳回页首。
// flushSync：路由默认延后提交，快速按方向键切 Tabs 时会丢掉后一下，焦点和选中项对不上
export const IN_PAGE_NAV = {
  preventScrollReset: true,
  flushSync: true,
} as const;

const pick = <T extends string | number>(
  raw: string | null,
  allowed: readonly T[],
  fallback: T
): T => allowed.find((v) => String(v) === raw) ?? fallback;

const parseShow = (raw: string | null): number =>
  raw && /^\d+$/.test(raw)
    ? Math.max(RUNS_PER_PAGE, Number(raw))
    : RUNS_PER_PAGE;

const parseYear = (raw: string | null, years: number[]): number | null =>
  years.find((y) => String(y) === raw) ?? null;

// years 为有跑步记录的年份，最新在前
export const parseAnalysisQuery = (
  params: URLSearchParams,
  years: number[]
): AnalysisQuery => ({
  section: pick(params.get('section'), SECTIONS, 'log'),
  view: pick(params.get('view'), LOG_VIEWS, 'day'),
  minKm: pick(params.get('distance'), MIN_KM_OPTIONS, 0),
  year: parseYear(params.get('year'), years),
  show: parseShow(params.get('show')),
});

// 返回新的参数对象，值等于默认值时删掉该参数
const withParam = (
  params: URLSearchParams,
  key: string,
  value: string | number | null,
  defaultValue: string | number | null
): URLSearchParams => {
  const next = new URLSearchParams(params);
  if (value === null || value === defaultValue) next.delete(key);
  else next.set(key, String(value));
  return next;
};

// 只改 patch 里给出的项，其余参数原样保留。
// 换筛选条件后列表是另一批跑步，已展开条数随之回到第一页
export const patchAnalysisQuery = (
  params: URLSearchParams,
  patch: Partial<AnalysisQuery>
): URLSearchParams => {
  const filterChanged = patch.minKm !== undefined || patch.year !== undefined;
  const entries: [
    string,
    string | number | null | undefined,
    string | number,
  ][] = [
    ['section', patch.section, 'log'],
    ['view', patch.view, 'day'],
    ['distance', patch.minKm, 0],
    ['year', patch.year, ''],
    ['show', filterChanged ? RUNS_PER_PAGE : patch.show, RUNS_PER_PAGE],
  ];
  return entries.reduce(
    (acc, [key, value, defaultValue]) =>
      value === undefined ? acc : withParam(acc, key, value, defaultValue),
    params
  );
};

// 首页热力图的年份，默认最新一年
export const parseHeatYear = (
  params: URLSearchParams,
  years: number[]
): number | null => parseYear(params.get('year'), years) ?? years[0] ?? null;

export const patchHeatYear = (
  params: URLSearchParams,
  year: number,
  years: number[]
): URLSearchParams => withParam(params, 'year', year, years[0] ?? null);
