import type { SplitPace, SplitHeartRate } from '@/data/types';
import { formatPace } from '@/lib/format';
import type { HrZone } from '@/design/tokens';

// 逐公里分段表格 — 对齐老前端 DayActivitySplitPanel：公里/配速/心率三列，
// 5 行一页，标出全场最快的一公里和心率最高的一公里。
// 标记只用加粗和文字：颜色在这张表里只表示心率区间，低强度跑步不该冒出红块。
// 翻页控件单独导出：表格放在整卡链接里时，按钮必须留在链接外面。

const SPLIT_PAGE_SIZE = 5;

export const splitPageCount = (rowCount: number): number =>
  Math.ceil(rowCount / SPLIT_PAGE_SIZE);

interface Row {
  km: number;
  paceSeconds: number;
  heartRate: number | null;
}

interface Props {
  splitPaces: SplitPace[];
  splitHeartRates: SplitHeartRate[] | null;
  resolveZone: (hr: number) => HrZone | null; // 由调用方用 makeZoneResolver 构造
  page: number; // 从 0 起
}

const Mark = ({ children }: { children: string }) => (
  <span className="ml-1.5 text-[11px] font-medium text-[var(--color-ink-2)]">
    {children}
  </span>
);

export const SplitTable = ({
  splitPaces,
  splitHeartRates,
  resolveZone,
  page,
}: Props) => {
  if (!splitPaces.length) {
    return <p className="text-sm text-[var(--color-ink-3)]">无分段数据</p>;
  }

  const hrByKm = new Map((splitHeartRates ?? []).map((h) => [h.km, h.avg_hr]));
  const rows: Row[] = splitPaces
    .map((s) => ({
      km: s.km,
      paceSeconds: s.pace_seconds,
      heartRate: hrByKm.get(s.km) ?? null,
    }))
    .sort((a, b) => a.km - b.km);

  const fastest = rows.reduce((best, r) =>
    r.paceSeconds < best.paceSeconds ? r : best
  );
  const peakHr = rows.reduce<Row | null>((best, r) => {
    if (r.heartRate == null) return best;
    if (
      best === null ||
      best.heartRate === null ||
      r.heartRate > best.heartRate
    ) {
      return r;
    }
    return best;
  }, null);

  const paged = rows.slice(
    page * SPLIT_PAGE_SIZE,
    page * SPLIT_PAGE_SIZE + SPLIT_PAGE_SIZE
  );

  return (
    <div>
      <div className="grid grid-cols-3 gap-2 border-b border-[var(--color-line)] pb-2 font-mono text-[10.5px] uppercase tracking-wide text-[var(--color-ink-3)]">
        <span>公里</span>
        <span>配速 /km</span>
        <span>心率 bpm</span>
      </div>
      <div className="divide-y divide-[var(--color-line)]">
        {paged.map((r) => {
          const isFastest = r.km === fastest.km;
          const isPeakHr = peakHr != null && r.km === peakHr.km;
          const zone = r.heartRate ? resolveZone(r.heartRate) : null;
          return (
            <div
              key={r.km}
              className="tnum grid grid-cols-3 gap-2 py-2 text-sm"
            >
              <span className="font-mono text-[var(--color-ink-3)]">
                {r.km}K
              </span>
              <span className={isFastest ? 'font-bold' : ''}>
                {formatPace(r.paceSeconds)}
                {isFastest && <Mark>最快</Mark>}
              </span>
              <span
                className={isPeakHr ? 'font-bold' : ''}
                style={{ color: zone?.inkColor }}
              >
                {r.heartRate ?? '--'}
                {isPeakHr && <Mark>最高</Mark>}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const SplitPager = ({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}) => (
  <div className="flex items-center justify-center gap-3 font-mono text-xs text-[var(--color-ink-3)]">
    <button
      type="button"
      onClick={() => onPage(page - 1)}
      disabled={page === 0}
      aria-label="上一页分段"
      className="rounded-[var(--radius-sm)] px-2 py-1 disabled:opacity-30"
    >
      ←
    </button>
    <span className="tnum">
      {page + 1} / {totalPages}
    </span>
    <button
      type="button"
      onClick={() => onPage(page + 1)}
      disabled={page >= totalPages - 1}
      aria-label="下一页分段"
      className="rounded-[var(--radius-sm)] px-2 py-1 disabled:opacity-30"
    >
      →
    </button>
  </div>
);
