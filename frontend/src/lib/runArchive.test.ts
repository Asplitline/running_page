import { describe, expect, it } from 'vitest';
import type { Activity } from '@/data/types';
import { filterRuns, runsByDay, runYears } from './runArchive';

const mk = (
  run_id: number,
  start_date_local: string,
  distance = 5000,
  type = 'Run'
): Activity => ({ run_id, start_date_local, distance, type }) as Activity;

const ids = (runs: Activity[]) => runs.map((a) => a.run_id);

describe('runYears', () => {
  it('去重后最新年份在前，只看跑步', () => {
    const acts = [
      mk(1, '2024-05-01 08:00:00'),
      mk(2, '2026-05-01 08:00:00'),
      mk(3, '2024-06-01 08:00:00'),
      mk(4, '2027-06-01 08:00:00', 5000, 'hiking'),
    ];
    expect(runYears(acts)).toEqual([2026, 2024]);
  });

  it('没有跑步时为空', () => {
    expect(runYears([])).toEqual([]);
  });
});

describe('filterRuns', () => {
  const acts = [
    mk(1, '2024-05-01 08:00:00', 9999),
    mk(2, '2024-05-02 08:00:00', 10000),
    mk(3, '2025-05-01 08:00:00', 21097),
    mk(4, '2026-05-01 08:00:00', 42195),
    mk(5, '2026-05-02 08:00:00', 60000, 'cycling'),
  ];

  it('不限条件时返回全部跑步，不含骑行', () => {
    expect(ids(filterRuns(acts, { minKm: 0, year: null }))).toEqual([
      1, 2, 3, 4,
    ]);
  });

  it('距离下限含边界值，差 1 米不算', () => {
    expect(ids(filterRuns(acts, { minKm: 10, year: null }))).toEqual([2, 3, 4]);
    expect(ids(filterRuns(acts, { minKm: 20, year: null }))).toEqual([3, 4]);
    expect(ids(filterRuns(acts, { minKm: 40, year: null }))).toEqual([4]);
  });

  it('距离和年份同时生效', () => {
    expect(ids(filterRuns(acts, { minKm: 10, year: 2024 }))).toEqual([2]);
    expect(filterRuns(acts, { minKm: 40, year: 2024 })).toEqual([]);
  });
});

describe('runsByDay', () => {
  it('同一天的多次跑步归到一起，按开始时间排序', () => {
    const map = runsByDay(
      [
        mk(2, '2024-03-20 19:00:00'),
        mk(1, '2024-03-20 07:00:00'),
        mk(3, '2024-03-21 07:00:00'),
        mk(4, '2024-03-21 09:00:00', 5000, 'hiking'),
        mk(5, '2025-03-20 07:00:00'),
      ],
      2024
    );
    expect([...map.keys()]).toEqual(['2024-03-20', '2024-03-21']);
    expect(ids(map.get('2024-03-20')!)).toEqual([1, 2]);
    expect(ids(map.get('2024-03-21')!)).toEqual([3]);
  });
});
