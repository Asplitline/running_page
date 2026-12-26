// 累计线图的标签摆放 (纯函数)。只决定显示哪些、放哪里，不管怎么画。
// 文字宽度按等宽字体估算，略偏大，宁可少显示一个也不重叠。

const CHAR_W = 8;
const GAP = 8;

// 中文按两个字符宽算
const textWidth = (text: string): number =>
  [...text].reduce((w, ch) => w + (ch > '\u2e80' ? 2 : 1), 0) * CHAR_W;

export interface YearSlot {
  year: number;
  x: number; // 该年起点
  lines: string[]; // 标签的每一行，按最宽的算
}

export interface YearLabel {
  x: number;
  anchor: 'start' | 'end';
}

// 最新一年必须能看到，放不下就靠右对齐；往前的年份会撞上后一个就不显示。
export const yearLabels = (
  slots: YearSlot[],
  width: number
): Map<number, YearLabel> => {
  const placed = new Map<number, YearLabel>();
  let limit = width; // 右侧已占用的边界
  for (const [i, slot] of [...slots].reverse().entries()) {
    const x = slot.x > 0 ? slot.x + GAP : slot.x;
    const w = Math.max(...slot.lines.map(textWidth));
    if (x + w <= limit) {
      placed.set(slot.year, { x, anchor: 'start' });
      limit = x - GAP;
    } else if (i === 0) {
      placed.set(slot.year, { x: width, anchor: 'end' });
      limit = width - w - GAP;
    }
  }
  return placed;
};

export interface MilestoneDot {
  km: number;
  x: number;
  y: number;
}

const STEPS_KM = [500, 1000, 2500, 5000, 10000];

// 跑得越久里程碑越密，换更大的间隔，直到相邻标签不再重叠。
// 标签在点的左上方，左边放不下的那个不显示。
export const pickMilestones = <T extends MilestoneDot>(
  dots: T[],
  widthOf: (dot: T) => number,
  labelH: number
): T[] => {
  const visible = dots.filter((d) => d.x >= widthOf(d));
  const byStep = STEPS_KM.map((step) =>
    visible.filter((d) => d.km % step === 0)
  );
  const fits = (list: T[]) =>
    list.every((d, i) => {
      const next = list[i + 1];
      if (!next) return true;
      return d.x <= next.x - widthOf(next) || d.y - labelH >= next.y;
    });
  return byStep.find(fits) ?? byStep[byStep.length - 1];
};
