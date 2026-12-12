import { cn } from '../../utils/cn'

export type Bar = {
  key: string
  label: string
  value: number
  note?: string
  fill?: string
}

export function BarList({ bars }: { bars: Bar[] }) {
  const max = Math.max(1, ...bars.map((bar) => bar.value))

  return (
    <ul className="flex flex-col gap-3">
      {bars.map((bar) => (
        <li
          key={bar.key}
          className="grid grid-cols-[8rem_1fr_auto] items-center gap-3"
        >
          <span className="truncate text-sm text-muted">{bar.label}</span>
          <div className="h-2 bg-border" aria-hidden="true">
            <div
              className={cn('h-full', bar.fill ?? 'bg-fg')}
              style={{ width: `${(bar.value / max) * 100}%` }}
            />
          </div>
          <span className="text-right font-mono text-sm tabular-nums">
            {bar.value}
            {bar.note && (
              <span className="ml-2 text-xs text-muted">{bar.note}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}
