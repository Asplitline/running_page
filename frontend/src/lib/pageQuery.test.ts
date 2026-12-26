import { describe, expect, it } from 'vitest';
import {
  parseAnalysisQuery,
  parseHeatYear,
  patchAnalysisQuery,
  patchHeatYear,
  RUNS_PER_PAGE,
} from './pageQuery';

const YEARS = [2026, 2025, 2024];
const parse = (search: string) =>
  parseAnalysisQuery(new URLSearchParams(search), YEARS);
const patch = (
  search: string,
  change: Parameters<typeof patchAnalysisQuery>[1]
) => patchAnalysisQuery(new URLSearchParams(search), change).toString();

const DEFAULTS = {
  section: 'log',
  view: 'day',
  minKm: 0,
  year: null,
  show: RUNS_PER_PAGE,
};

describe('parseAnalysisQuery', () => {
  it('没有参数时全部取默认值', () => {
    expect(parse('')).toEqual(DEFAULTS);
  });

  it('读出全部参数', () => {
    expect(
      parse('section=deep&view=month&distance=20&year=2025&show=72')
    ).toEqual({
      section: 'deep',
      view: 'month',
      minKm: 20,
      year: 2025,
      show: 72,
    });
  });

  it('认不出的值回到默认', () => {
    expect(parse('section=x&view=week&distance=15&year=1999&show=-3')).toEqual(
      DEFAULTS
    );
    expect(parse('show=abc').show).toBe(RUNS_PER_PAGE);
    expect(parse('show=1').show).toBe(RUNS_PER_PAGE);
  });
});

describe('patchAnalysisQuery', () => {
  it('写入非默认值，默认值不出现在 URL 里', () => {
    expect(patch('', { view: 'month' })).toBe('view=month');
    expect(patch('view=month', { view: 'day' })).toBe('');
    expect(patch('year=2025', { year: null })).toBe('');
  });

  it('只改指定项，保留其他参数', () => {
    expect(patch('distance=10&utm=a', { section: 'deep' })).toBe(
      'distance=10&utm=a&section=deep'
    );
  });

  it('换筛选条件后回到第一页，切换视图则不动', () => {
    expect(patch('show=72', { minKm: 10 })).toBe('distance=10');
    expect(patch('show=72', { year: 2024 })).toBe('year=2024');
    expect(patch('show=72', { view: 'month' })).toBe('show=72&view=month');
  });

  it('不改动传入的参数对象', () => {
    const params = new URLSearchParams('view=month');
    patchAnalysisQuery(params, { view: 'year' });
    expect(params.toString()).toBe('view=month');
  });

  it('写入后能原样读回', () => {
    const query = {
      section: 'log',
      view: 'day',
      minKm: 40,
      year: 2026,
    } as const;
    expect(parse(patch('', query))).toEqual({ ...DEFAULTS, ...query });
  });
});

describe('首页热力图年份', () => {
  const heatYear = (search: string, years = YEARS) =>
    parseHeatYear(new URLSearchParams(search), years);

  it('默认最新一年，未知年份也回到最新一年', () => {
    expect(heatYear('')).toBe(2026);
    expect(heatYear('year=1999')).toBe(2026);
    expect(heatYear('year=2024')).toBe(2024);
    expect(heatYear('', [])).toBeNull();
  });

  it('最新一年不写进 URL', () => {
    const base = new URLSearchParams('year=2024');
    expect(patchHeatYear(base, 2025, YEARS).toString()).toBe('year=2025');
    expect(patchHeatYear(base, 2026, YEARS).toString()).toBe('');
  });
});
