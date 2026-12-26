import { describe, expect, it } from 'vitest';
import { nextRunDay } from './heatmapNav';

const DAYS = ['2024-02-26', '2024-02-28', '2024-03-04', '2024-03-20'];

describe('nextRunDay', () => {
  it('上下键走到相邻的跑步日', () => {
    expect(nextRunDay(DAYS, '2024-02-28', 'ArrowUp')).toBe('2024-02-26');
    expect(nextRunDay(DAYS, '2024-02-28', 'ArrowDown')).toBe('2024-03-04');
  });

  it('左右键至少跨一周，跨闰日也正确', () => {
    expect(nextRunDay(DAYS, '2024-02-26', 'ArrowRight')).toBe('2024-03-04');
    expect(nextRunDay(DAYS, '2024-03-04', 'ArrowLeft')).toBe('2024-02-26');
  });

  it('走到头停在首尾', () => {
    expect(nextRunDay(DAYS, '2024-02-26', 'ArrowLeft')).toBe('2024-02-26');
    expect(nextRunDay(DAYS, '2024-03-20', 'ArrowDown')).toBe('2024-03-20');
    // 左边再没有跑步日，不应跳到同一周的别的日子
    expect(nextRunDay(DAYS, '2024-02-28', 'ArrowLeft')).toBe('2024-02-28');
    expect(nextRunDay(DAYS, '2024-03-04', 'Home')).toBe('2024-02-26');
    expect(nextRunDay(DAYS, '2024-03-04', 'End')).toBe('2024-03-20');
  });

  it('其他按键和空数据返回 null', () => {
    expect(nextRunDay(DAYS, '2024-03-04', 'Enter')).toBeNull();
    expect(nextRunDay([], '2024-03-04', 'ArrowUp')).toBeNull();
  });
});
