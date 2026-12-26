// 热力图的键盘移动：格子按列是周、按行是星期，方向键按同样的方位走，
// 跳过没跑的日子，走到头就停住。

const DAY_MS = 86_400_000;

const shiftDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

// runDays 为升序的 YYYY-MM-DD。不是导航键时返回 null
export const nextRunDay = (
  runDays: string[],
  current: string,
  key: string
): string | null => {
  const first = runDays[0];
  const last = runDays[runDays.length - 1];
  if (first === undefined) return null;

  const onOrBefore = (limit: string) =>
    runDays.filter((d) => d <= limit).pop() ?? current;
  const onOrAfter = (limit: string) =>
    runDays.find((d) => d >= limit) ?? current;

  switch (key) {
    case 'ArrowUp':
      return onOrBefore(shiftDays(current, -1));
    case 'ArrowDown':
      return onOrAfter(shiftDays(current, 1));
    case 'ArrowLeft':
      return onOrBefore(shiftDays(current, -7));
    case 'ArrowRight':
      return onOrAfter(shiftDays(current, 7));
    case 'Home':
      return first;
    case 'End':
      return last;
    default:
      return null;
  }
};
