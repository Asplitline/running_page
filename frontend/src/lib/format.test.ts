import { formatDate, formatDuration, formatKm, formatPace } from './format';

describe('formatKm', () => {
  it('千分位', () => {
    expect(formatKm(2192)).toBe('2,192');
  });
  it('保留 1 位小数并加千分位', () => {
    expect(formatKm(1234.5)).toBe('1,234.5');
  });
  it('小数 0 → 3', () => {
    expect(formatKm(0)).toBe('0');
  });
});

describe('formatPace', () => {
  it('秒数进位到分钟，不会出现 5:60', () => {
    expect(formatPace(359.6)).toBe('6:00');
    expect(formatPace(305)).toBe('5:05');
  });
});

describe('formatDuration', () => {
  it('不足 1 小时不带 0:', () => {
    expect(formatDuration('0:33:32')).toBe('33:32');
    expect(formatDuration('3:46:01')).toBe('3:46:01');
  });
  it('缺时长显示占位', () => {
    expect(formatDuration('')).toBe('--');
  });
});

describe('formatDate', () => {
  it('去掉时间', () => {
    expect(formatDate('2024-03-24 07:33:31')).toBe('2024-03-24');
  });
});
