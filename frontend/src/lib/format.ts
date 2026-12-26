import { durationToSeconds } from './analytics';

// 纯格式化函数。数值展示统一走这里。

// 米 → 公里，保留 1 位
export const toKm = (meters: number): number =>
  Math.round((meters / 1000) * 10) / 10;

// 秒 → "M:SS"(配速用)。先取整再拆分，否则 359.6 秒会变成 "5:60"
export const formatPace = (secPerKm: number): string => {
  const total = Math.round(secPerKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

// "H:MM:SS.ffffff" → "33:32" 或 "3:46:01"，不足 1 小时不带 "0:"
export const formatDuration = (raw: string): string =>
  raw ? formatClock(durationToSeconds(raw)) : '--';

// "2024-03-24 07:33:31" → "2024-03-24"
export const formatDate = (local: string): string => local.slice(0, 10);

// "2024-03-24 …" → "2024年3月24日" (读屏用，数字格式会被逐个念出来)
export const formatDateCn = (local: string): string => {
  const [y, m, d] = local.slice(0, 10).split('-').map(Number);
  return `${y}年${m}月${d}日`;
};

// 秒 → 时钟格式 ("M:SS" 或 "H:MM:SS",PB 用时展示)
export const formatClock = (totalSeconds: number): string => {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.round(totalSeconds % 60);
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
};

// 公里数 → 千分位字符串 (用于总览大数字，如 2192 → "2,192")
export const formatKm = (km: number): string =>
  km.toLocaleString('en-US', { maximumFractionDigits: 1 });

// 佳明训练状态 → 中文，名称取自佳明官方中文手册
const TRAINING_STATUS_TEXT: Record<string, string> = {
  PEAKING: '巅峰状态',
  PRODUCTIVE: '高效训练',
  MAINTAINING: '维持效果',
  RECOVERY: '恢复训练',
  UNPRODUCTIVE: '效率不佳',
  STRAINED: '紧绷',
  OVERREACHING: '过度训练',
  DETRAINING: '训练中断',
  NO_STATUS: '无状态',
};

// "UNPRODUCTIVE_2" → "效率不佳"。末尾数字是佳明内部的文案编号；不认识的状态返回 null
export const formatTrainingStatus = (raw: string | null): string | null =>
  raw === null ? null : TRAINING_STATUS_TEXT[raw.replace(/_\d+$/, '')] ?? null;
