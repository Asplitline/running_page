import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// 锁住 WCAG AA：小字在它真实压着的底色上都要 >=4.5:1，亮暗两套都算

const css = readFileSync(
  resolve(process.cwd(), 'src/styles/index.css'),
  'utf8'
);
const readVars = (block: string): Record<string, string> =>
  Object.fromEntries(
    [...block.matchAll(/--color-([\w-]+):\s*([^;]+);/g)].map((m) => [
      m[1],
      m[2],
    ])
  );
// 暗色写了两份 (手动切换 / 跟随系统)，两份都要查
const manualAt = css.indexOf(":root[data-theme='dark']");
const systemAt = css.indexOf('@media (prefers-color-scheme: dark)');
const light = readVars(css.slice(0, manualAt));
const manualDark = { ...light, ...readVars(css.slice(manualAt, systemAt)) };
const systemDark = { ...light, ...readVars(css.slice(systemAt)) };

// 暗色的 z*-ink 是 var(--color-z*) 引用，取到底层色值
const colorOf = (vars: Record<string, string>, name: string): string => {
  const ref = vars[name].match(/^var\(--color-([\w-]+)\)$/);
  return ref ? colorOf(vars, ref[1]) : vars[name];
};

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const PAIRS: [string, string][] = [
  ['ink-2', 'heat-0'],
  ['ink-2', 'heat-future'],
  ['ink', 'heat-1'],
  ['ink', 'heat-2'],
  ['ink', 'heat-3'],
  ['heat-4-ink', 'heat-4'],
  ['heat-5-ink', 'heat-5'],
  ...['ink-3', 'z1-ink', 'z2-ink', 'z3-ink', 'z4-ink', 'z5-ink'].flatMap(
    (ink): [string, string][] => [
      [ink, 'paper'],
      [ink, 'card'],
      [ink, 'card-2'],
    ]
  ),
];

describe.each([
  ['亮色', light],
  ['手动暗色', manualDark],
  ['系统暗色', systemDark],
])('%s文字对比度', (_, vars) => {
  it.each(PAIRS)('%s 在 %s 上', (ink, bg) => {
    expect(
      contrast(colorOf(vars, ink), colorOf(vars, bg))
    ).toBeGreaterThanOrEqual(4.5);
  });
});
