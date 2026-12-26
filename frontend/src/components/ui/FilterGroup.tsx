// 单选筛选条 — 外观对齐 Tabs 的 pill。筛选不切换面板，所以不用 Tabs 的 tablist 语义，
// 用一组带按下状态的按钮。

interface Option<T> {
  value: T;
  label: string;
}

interface Props<T> {
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
}

export const FilterGroup = <T extends string | number | null>({
  label,
  options,
  value,
  onChange,
}: Props<T>) => (
  <div role="group" aria-label={label} className="flex items-center gap-2">
    <span className="shrink-0 text-xs text-[var(--color-ink-3)]" aria-hidden>
      {label}
    </span>
    <div className="flex flex-wrap gap-1 rounded-[var(--radius-pill)] bg-[var(--color-card-2)] p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => {
            if (o.value !== value) onChange(o.value);
          }}
          className="tnum rounded-[var(--radius-pill)] px-3 py-1.5 font-mono text-xs text-[var(--color-ink-2)] outline-none transition-colors hover:text-[var(--color-ink)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] aria-pressed:bg-[var(--color-segment-active)] aria-pressed:font-semibold aria-pressed:text-[var(--color-ink)] aria-pressed:shadow-[var(--shadow-soft)]"
        >
          {o.label}
        </button>
      ))}
    </div>
  </div>
);
