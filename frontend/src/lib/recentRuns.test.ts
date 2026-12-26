import { splitRunName } from './recentRuns';

describe('splitRunName', () => {
  it('半角连字符分隔 → 拆出训练类型', () => {
    expect(splitRunName('成都市 - 乳酸阈值')).toEqual({
      place: '成都市',
      workout: '乳酸阈值',
    });
  });
  it('全角破折号分隔 (数据里两种都有)', () => {
    expect(splitRunName('成都市 – 基础训练')).toEqual({
      place: '成都市',
      workout: '基础训练',
    });
  });
  it('无分隔符的普通跑 → workout 为 null', () => {
    expect(splitRunName('成都市 跑步')).toEqual({
      place: '成都市 跑步',
      workout: null,
    });
  });
  it('训练类型含连字符时只按首个分隔符拆', () => {
    expect(splitRunName('成都市 - 200m * 15')).toEqual({
      place: '成都市',
      workout: '200m * 15',
    });
  });
  it('空串安全', () => {
    expect(splitRunName('')).toEqual({ place: '', workout: null });
  });
});
