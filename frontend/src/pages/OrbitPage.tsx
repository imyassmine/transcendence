import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'

import { Button } from '../components/ui/Button'
import { PageHeader } from '../components/ui/PageHeader'
import { RiskMeter } from '../components/ui/RiskMeter'
import { DeadlineBar, StatusTag } from '../components/ui/StatusTag'
import { LoadError, Loading } from '../components/ui/LoadState'
import { riskLevel, type Organisation, type RiskLevel } from '../data/organisations'
import { cn } from '../utils/cn'
import { daysLeft, daysSince, LEGAL_DELAY_DAYS } from '../utils/dates'
import { useOrganisations } from '../utils/organisations'
import { statusLabel } from '../utils/status'

const SIZE = 440
const CENTER = SIZE / 2
const LEVELS: RiskLevel[] = ['high', 'medium', 'low']
const ZONES: Record<RiskLevel, number> = { high: 105, medium: 163, low: 215 }
const ZONE_FILL: Record<RiskLevel, string> = {
  high: 'fill-accent/25',
  medium: 'fill-warning/20',
  low: 'fill-success/15',
}
const BANDS: Record<RiskLevel, [number, number]> = { high: [46, 90], medium: [122, 150], low: [176, 204] }
const LABEL_GAP = (70 * Math.PI) / 180
const SPAN = 2 * Math.PI - LABEL_GAP
const MAX_DOT = 11
const MIN_DOT = 3
const DOT_GAP = 8
const FEW = 14

type Placed = {
  org: Organisation
  x: number
  y: number
  r: number
}

function capacity(radius: number, dot: number): number {
  return Math.floor((SPAN * radius) / (2 * dot + DOT_GAP))
}

function maxTracks(level: RiskLevel, dot: number): number {
  const [inner, outer] = BANDS[level]
  return Math.floor((outer - inner) / (2 * dot + DOT_GAP)) + 1
}

function trackRadii(level: RiskLevel, count: number): number[] {
  const [inner, outer] = BANDS[level]
  if (count === 1) return [(inner + outer) / 2]
  return Array.from({ length: count }, (_, i) => inner + ((outer - inner) * i) / (count - 1))
}

function total(radii: number[], dot: number): number {
  return radii.reduce((sum, radius) => sum + capacity(radius, dot), 0)
}

function fitDot(counts: Record<RiskLevel, number>): number {
  for (let dot = MAX_DOT; dot > MIN_DOT; dot -= 0.5) {
    if (LEVELS.every((level) => total(trackRadii(level, maxTracks(level, dot)), dot) >= counts[level])) return dot
  }
  return MIN_DOT
}

function tracksFor(level: RiskLevel, n: number, dot: number): number[] {
  const most = maxTracks(level, dot)
  for (let k = 1; k < most; k += 1) {
    const radii = trackRadii(level, k)
    if (total(radii, dot) >= n) return radii
  }
  return trackRadii(level, most)
}

function split(n: number, radii: number[], dot: number): number[] {
  const sum = radii.reduce((a, b) => a + b, 0)
  const counts = radii.map((radius) => Math.min(capacity(radius, dot), Math.floor((n * radius) / sum)))
  let left = n - counts.reduce((a, b) => a + b, 0)
  while (left > 0) {
    let best = -1
    radii.forEach((radius, i) => {
      const spare = capacity(radius, dot) - counts[i]
      if (spare > 0 && (best === -1 || spare > capacity(radii[best], dot) - counts[best])) best = i
    })
    if (best === -1) best = radii.length - 1
    counts[best] += 1
    left -= 1
  }
  return counts
}

function placeOnOrbits(orgs: Organisation[]): Placed[] {
  const byLevel: Record<RiskLevel, Organisation[]> = { high: [], medium: [], low: [] }
  for (const org of orgs) byLevel[riskLevel(org.risk)].push(org)

  const dot = fitDot({ high: byLevel.high.length, medium: byLevel.medium.length, low: byLevel.low.length })

  return LEVELS.flatMap((level) => {
    const onRing = [...byLevel[level]].sort((a, b) => b.risk - a.risk)
    const radii = tracksFor(level, onRing.length, dot)
    const counts = split(onRing.length, radii, dot)
    let next = 0

    return radii.flatMap((radius, track) =>
      onRing.slice(next, (next += counts[track])).map((org, index) => {
        const share = (index + ((track * 0.37) % 1)) / counts[track]
        const angle = -Math.PI / 2 + LABEL_GAP / 2 + share * SPAN
        return { org, x: CENTER + radius * Math.cos(angle), y: CENTER + radius * Math.sin(angle), r: dot }
      }),
    )
  })
}

function highestRisk(orgs: Organisation[]): Organisation | undefined {
  return orgs.reduce<Organisation | undefined>((best, org) => (!best || org.risk > best.risk ? org : best), undefined)
}

export function OrbitPage() {
  const [state, reload] = useOrganisations()

  if (state.status === 'loading') return <Loading />
  if (state.status !== 'ready') return <LoadError onRetry={reload} />

  return <Orbit orgs={state.data} />
}

function Orbit({ orgs }: { orgs: Organisation[] }) {
  const { t } = useTranslation()
  const placed = placeOnOrbits(orgs)
  const [selectedId, setSelectedId] = useState(() => highestRisk(orgs)?.id)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const few = orgs.length <= FEW
  const drawn = [...placed].sort((a, b) => Number(a.org.id === selectedId) - Number(b.org.id === selectedId))
  const labelled = few ? placed : placed.filter(({ org }) => org.id === selectedId || org.id === hoverId)
  const selected = orgs.find((org) => org.id === selectedId)

  function handleKey(event: KeyboardEvent, org: Organisation) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setSelectedId(org.id)
    }
  }

  return (
    <>
      <PageHeader title={t('orbit.title')} subtitle={t('orbit.subtitle')} />

      <div className="mt-8 grid grid-cols-1 gap-10 2xl:grid-cols-[minmax(0,1fr)_16rem] 2xl:items-start">
        <div>
          <svg
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            className="mx-auto w-full max-w-2xl overflow-visible"
            role="group"
            aria-label={t('orbit.title')}
          >
            {[...LEVELS].reverse().map((level) => (
              <g key={level}>
                <circle cx={CENTER} cy={CENTER} r={ZONES[level]} className="fill-bg" />
                <circle cx={CENTER} cy={CENTER} r={ZONES[level]} className={cn(ZONE_FILL[level], 'stroke-fg/30')} strokeWidth={1.5} />
              </g>
            ))}

            {LEVELS.map((level) => (
              <text
                key={level}
                x={CENTER}
                y={CENTER - ZONES[level] + 16}
                textAnchor="middle"
                className="fill-fg/80 font-mono text-[12px] font-medium tracking-widest uppercase"
              >
                {t(`risk.${level}`)}
              </text>
            ))}

            <circle cx={CENTER} cy={CENTER} r={28} className="fill-fg" />
            <text x={CENTER} y={CENTER + 4} textAnchor="middle" className="fill-bg font-mono text-[11px] font-medium uppercase">
              {t('orbit.you')}
            </text>

            {drawn.map(({ org, x, y, r }) => {
              const { state } = org
              const isSelected = org.id === selectedId
              const arc = r + 4
              const arcLength = 2 * Math.PI * arc
              const left = state.kind === 'pending' ? daysLeft(state.sentAt) : 0
              const progress = state.kind === 'pending'
                ? Math.min(Math.max(daysSince(state.sentAt), 0), LEGAL_DELAY_DAYS) / LEGAL_DELAY_DAYS
                : 0

              return (
                <g
                  key={org.id}
                  role="button"
                  tabIndex={few ? 0 : -1}
                  aria-pressed={isSelected}
                  aria-label={t('orbit.nodeLabel', { site: org.site, risk: org.risk, status: statusLabel(state, t) })}
                  onClick={() => setSelectedId(org.id)}
                  onKeyDown={(event) => handleKey(event, org)}
                  onMouseEnter={() => setHoverId(org.id)}
                  onMouseLeave={() => setHoverId(null)}
                  onFocus={() => setHoverId(org.id)}
                  onBlur={() => setHoverId(null)}
                  className="group cursor-pointer outline-none"
                >
                  <circle cx={x} cy={y} r={Math.max(r + 5, 9)} className="fill-transparent" />
                  <circle
                    cx={x}
                    cy={y}
                    r={arc + 4}
                    className={cn(
                      'fill-transparent stroke-fg',
                      isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-50 group-focus-visible:opacity-100',
                    )}
                    strokeWidth={2}
                    strokeDasharray={isSelected ? undefined : '3 3'}
                  />

                  {state.kind === 'pending' && (
                    <>
                      <circle cx={x} cy={y} r={arc} className="fill-none stroke-border" strokeWidth={2.5} />
                      <circle
                        cx={x}
                        cy={y}
                        r={arc}
                        className={cn('fill-none', left < 0 ? 'stroke-accent' : 'stroke-fg')}
                        strokeWidth={2.5}
                        strokeDasharray={`${progress * arcLength} ${arcLength}`}
                        transform={`rotate(-90 ${x} ${y})`}
                      />
                      <circle cx={x} cy={y} r={Math.max(r - 2, 1.5)} className="fill-fg" />
                    </>
                  )}

                  {state.kind === 'todo' && (
                    <circle
                      cx={x}
                      cy={y}
                      r={r}
                      className={isSelected ? 'fill-accent stroke-fg' : 'fill-bg stroke-fg'}
                      strokeWidth={r > 6 ? 2 : 1.5}
                    />
                  )}

                  {state.kind === 'erased' && (
                    <>
                      <circle
                        cx={x}
                        cy={y}
                        r={r}
                        className={r >= 7 ? 'fill-bg stroke-success' : 'fill-success stroke-success'}
                        strokeWidth={2}
                      />
                      {r >= 7 && (
                        <path
                          d={`M ${x - r * 0.45} ${y} l ${r * 0.32} ${r * 0.32} l ${r * 0.55} ${-r * 0.68}`}
                          className="fill-none stroke-success"
                          strokeWidth={2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                    </>
                  )}
                </g>
              )
            })}

            {labelled.map(({ org, x, y, r }) => {
              const left = org.state.kind === 'pending' ? daysLeft(org.state.sentAt) : 0
              const anchor = x > CENTER + 60 ? 'end' : x < CENTER - 60 ? 'start' : 'middle'
              const dx = anchor === 'end' ? -(r + 8) : anchor === 'start' ? r + 8 : 0
              const dy = anchor === 'middle' ? (y < CENTER ? -(r + 12) : r + 21) : 4
              const selected = org.id === selectedId

              return (
                <g key={org.id} pointerEvents="none">
                  <text
                    x={x + dx}
                    y={y + dy}
                    textAnchor={anchor}
                    paintOrder="stroke"
                    strokeWidth={4}
                    strokeLinejoin="round"
                    className={cn('stroke-bg font-mono text-[14px] fill-fg', selected && 'font-semibold')}
                  >
                    {org.site}
                  </text>
                  {org.state.kind === 'pending' && (
                    <text
                      x={x + dx}
                      y={y + dy + (anchor === 'middle' && y < CENTER ? -15 : 15)}
                      textAnchor={anchor}
                      paintOrder="stroke"
                      strokeWidth={4}
                      strokeLinejoin="round"
                      className={cn('stroke-bg font-mono text-[12px] font-medium tabular-nums', left < 0 ? 'fill-accent' : 'fill-warning')}
                    >
                      {left < 0 ? t('status.overdue') : t('status.daysLeft', { count: left })}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>

          <ul className="mt-8 flex flex-wrap justify-center gap-x-8 gap-y-3 font-mono text-sm text-fg">
            <LegendItem label={t('status.todo')}>
              <circle cx={8} cy={8} r={5} className="fill-bg stroke-fg" strokeWidth={1.5} />
            </LegendItem>
            <LegendItem label={t('orbit.legendPending')}>
              <circle cx={8} cy={8} r={6.5} className="fill-none stroke-fg" strokeWidth={1.5} />
              <circle cx={8} cy={8} r={3.5} className="fill-fg" />
            </LegendItem>
            <LegendItem label={t('status.erased')}>
              <circle cx={8} cy={8} r={5} className="fill-bg stroke-success" strokeWidth={1.5} />
              <path d="M 6 8 l 1.5 1.5 l 2.5 -3" className="fill-none stroke-success" strokeWidth={1.5} strokeLinecap="round" />
            </LegendItem>
          </ul>
        </div>

        <div className="flex flex-col gap-8">
          {selected && <DetailPanel org={selected} />}
          <OrgList orgs={orgs} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
      </div>
    </>
  )
}

function OrgList({
  orgs,
  selectedId,
  onSelect,
}: {
  orgs: Organisation[]
  selectedId: string | undefined
  onSelect: (id: string) => void
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = orgs.filter((org) => words.every((word) => `${org.site} ${org.domain}`.toLowerCase().includes(word)))

  return (
    <section aria-label={t('orbit.listTitle')}>
      <h2 className="border-b border-fg pb-2 font-mono text-xs tracking-widest uppercase">
        {t('orbit.listTitle')} · {shown.length}
      </h2>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('orbit.filter')}
        aria-label={t('orbit.filter')}
        className="mt-3 h-10 w-full rounded-box border border-border bg-surface px-3 text-sm outline-none focus:border-fg"
      />
      <ul className="mt-2 max-h-80 overflow-y-auto">
        {shown.map((org) => (
          <li key={org.id}>
            <button
              type="button"
              aria-pressed={org.id === selectedId}
              onClick={() => onSelect(org.id)}
              className={cn(
                'flex w-full items-center justify-between gap-3 border-b border-border px-2 py-2 text-left text-sm hover:bg-surface',
                org.id === selectedId && 'bg-surface font-semibold',
              )}
            >
              <span className="truncate">{org.site}</span>
              <span className="flex shrink-0 items-center gap-2 font-mono text-xs tabular-nums text-muted">
                {org.state.kind === 'erased' && <span className="text-success">✓</span>}
                {org.state.kind === 'pending' && <span className="text-warning">●</span>}
                {org.risk}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function LegendItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <svg viewBox="0 0 16 16" className="size-5" aria-hidden="true">{children}</svg>
      {label}
    </li>
  )
}

function DetailPanel({ org }: { org: Organisation }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { state } = org

  return (
    <aside aria-live="polite" className="border-t border-fg pt-6 2xl:border-t-0 2xl:border-l 2xl:border-border 2xl:pt-0 2xl:pl-6">
      <h2 className="font-mono text-xl">{org.site}</h2>
      <p className="mt-1 font-mono text-xs text-muted">
        {org.domain} · {t(`findings:categories.${org.type}`)}
      </p>

      <dl className="mt-6 flex flex-col gap-5">
        <Field label={t('organisation.risk')}>
          <RiskMeter value={org.risk} />
        </Field>
        <Field label={t('organisation.status')}>
          {state.kind === 'pending' ? <DeadlineBar sentAt={state.sentAt} /> : <StatusTag state={state} />}
        </Field>
        <Field label={t('organisation.dataFound', { count: org.found.length })}>
          <ul className="flex flex-wrap gap-1.5">
            {org.found.map((kind) => (
              <li key={kind} className="rounded-box border border-border px-2 py-0.5 text-xs">
                {t(`dataKinds.${kind}`)}
              </li>
            ))}
          </ul>
        </Field>
      </dl>

      <div className="mt-8 flex flex-col items-start gap-3">
        {state.kind === 'todo' && (
          <Button onClick={() => navigate(`/requests/${org.id}`)}>{t('organisation.start')}</Button>
        )}
        {state.kind === 'pending' && (
          <Link to={`/requests/${org.id}`} className="font-mono text-xs underline underline-offset-4 hover:text-accent">
            {t('organisation.viewRequest')} →
          </Link>
        )}
        <Link to={`/organisations/${org.id}`} className="font-mono text-xs underline underline-offset-4 hover:text-accent">
          {t('orbit.open')} →
        </Link>
      </div>
    </aside>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-mono text-xs tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-2">{children}</dd>
    </div>
  )
}
