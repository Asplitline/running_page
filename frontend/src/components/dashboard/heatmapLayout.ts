// 热力日历的布局计算 — 与渲染分离,便于对"不溢出"这个契约做回归测试。

export const HEAT_GAP = 3; // 格子间距 px
export const HEAT_AXIS_W = 18; // 星期轴宽 + 与网格的间距
export const HEAT_CELL_MAX = 32; // 超宽屏上再大就喧宾夺主了
export const HEAT_CELL_READABLE = 11; // 小于它就先折行
export const HEAT_CELL_MIN = 8;
export const HEAT_SEGMENTS = [1, 2, 3] as const; // 候选分段数(按月均分)

export interface HeatLayout {
  segments: number;
  cell: number;
}

// 该年每月天数(含闰年)
export const monthLengths = (year: number): number[] =>
  Array.from({ length: 12 }, (_, m) => new Date(year, m + 1, 0).getDate());

// 把一年按月边界均分成 n 段,返回各段起始日序号(含末尾哨兵)
export const segmentBounds = (year: number, n: number): number[] => {
  const lens = monthLengths(year);
  const per = 12 / n;
  const out = [0];
  for (let i = 1; i <= n; i++) {
    out.push(lens.slice(0, per * i).reduce((a, b) => a + b, 0));
  }
  return out;
};

// 某段占多少列。段首日的星期决定前置空格,会影响列数。
export const segmentCols = (
  from: number,
  to: number,
  firstWeekday: number
): number => Math.ceil((to - from + ((from + firstWeekday) % 7)) / 7);

// 分成 n 段时，最宽的一段有多少列
const maxColsOf = (
  segments: number,
  year: number,
  firstWeekday: number
): number => {
  const bounds = segmentBounds(year, segments);
  return Math.max(
    ...bounds
      .slice(0, -1)
      .map((from, i) => segmentCols(from, bounds[i + 1], firstWeekday))
  );
};

// 某个布局实际需要多宽(取最宽的那一段)
export const heatLayoutWidth = (
  layout: HeatLayout,
  year: number,
  firstWeekday: number
): number =>
  maxColsOf(layout.segments, year, firstWeekday) * (layout.cell + HEAT_GAP) +
  HEAT_AXIS_W;

// 选布局:能单行就单行,格子放大到铺满宽度;单行格子会小于可读下限时才折行。
export const pickHeatLayout = (
  available: number,
  year: number,
  firstWeekday: number
): HeatLayout => {
  const cellFor = (segments: number): number => {
    const cols = maxColsOf(segments, year, firstWeekday);
    return Math.min(
      Math.floor((available - HEAT_AXIS_W) / cols) - HEAT_GAP,
      HEAT_CELL_MAX
    );
  };
  const segments =
    HEAT_SEGMENTS.find((n) => cellFor(n) >= HEAT_CELL_READABLE) ??
    HEAT_SEGMENTS[HEAT_SEGMENTS.length - 1];
  // 极窄容器(<270px)下仍会略微超出,但这已窄于任何真实设备的可用宽度,
  // 再降只会让格子小到不可读。
  return { segments, cell: Math.max(cellFor(segments), HEAT_CELL_MIN) };
};
