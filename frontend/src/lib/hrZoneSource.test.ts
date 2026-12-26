import { describe, expect, it } from 'vitest';
import type { Activity } from '@/data/types';
import { hrZoneSource } from './hrZoneSource';

const zonesFrom = (lows: number[]) =>
  lows.map((low_boundary, i) => ({ zone: i + 1, seconds: 60, low_boundary }));

const mk = (date: string, lows: number[] | null): Activity =>
  ({
    start_date_local: `${date} 08:00:00`,
    hr_zones: lows && zonesFrom(lows),
  }) as Activity;

const AUG = mk('2026-08-16', [100, 118, 134, 158, 173]);
const DEC = mk('2026-12-23', [104, 122, 139, 163, 180]);
const OLD = mk('2024-03-24', null);

describe('hrZoneSource', () => {
  it('自己有佳明分区就用自己的', () => {
    const source = hrZoneSource(AUG, [DEC, AUG, OLD]);
    expect(source.zones).toBe(AUG.hr_zones);
    expect(source.borrowedFrom).toBeNull();
  });

  it('没有分区的借最近一次的，与数组顺序无关', () => {
    for (const all of [
      [AUG, DEC, OLD],
      [OLD, DEC, AUG],
    ]) {
      const source = hrZoneSource(OLD, all);
      expect(source.zones).toBe(DEC.hr_zones);
      expect(source.borrowedFrom).toBe('2026-12-23');
    }
  });

  it('下界全是 0 的分区等于没有', () => {
    const zeroed = mk('2026-12-24', [0, 0, 0, 0, 0]);
    expect(hrZoneSource(zeroed, [zeroed, DEC]).borrowedFrom).toBe('2026-12-23');
  });

  it('全部记录都没有分区时返回 null，由调用方按年龄估算', () => {
    expect(hrZoneSource(OLD, [OLD])).toEqual({
      zones: null,
      borrowedFrom: null,
    });
  });
});
