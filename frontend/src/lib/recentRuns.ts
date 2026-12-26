// 从活动名拆出地点与训练类型。

export interface RunName {
  place: string; // 地点，如 "成都市"
  workout: string | null; // 训练类型，如 "乳酸阈值"；普通跑为 null
}

// 活动名形如 "成都市 - 乳酸阈值"(有意图的课表) 或 "成都市 跑步"(普通跑)。
// 数据里半角 "-" 与全角 "–" 混用,两种都认；训练类型自身可能含分隔符
// (如 "200m * 15")，故只按首个分隔符切一刀。
export const splitRunName = (name: string): RunName => {
  const m = name.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (!m) return { place: name, workout: null };
  return { place: m[1].trim(), workout: m[2].trim() };
};
