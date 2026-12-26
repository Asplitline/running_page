// 档位 → 背景色 token。用热力专用暖色梯度(非心率分区 Z1-Z5):
// 距离是单调量,色阶必须同色系由浅到深,绿→黄→红的分区色会让相邻档看着无序。
// 格子和图例共用这一份
export const HEAT_LEVEL_BG = [
  'var(--color-heat-0)',
  'var(--color-heat-1)',
  'var(--color-heat-2)',
  'var(--color-heat-3)',
  'var(--color-heat-4)',
  'var(--color-heat-5)',
] as const;
