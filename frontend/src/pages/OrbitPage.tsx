import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'

import { Button } from '../components/ui/Button'
import { PageHeader } from '../components/ui/PageHeader'
import { RiskMeter } from '../components/ui/RiskMeter'
import { DeadlineBar, StatusTag } from '../components/ui/StatusTag'
import { ORGANISATIONS, riskLevel, type Organisation, type RiskLevel } from '../data/organisations'
import { cn } from '../utils/cn'
import { daysLeft, daysSince, LEGAL_DELAY_DAYS } from '../utils/dates'
import { statusLabel } from '../utils/status'

const SIZE = 440
const CENTER = SIZE / 2
const LEVELS: RiskLevel[] = ['high', 'medium', 'low']
const ORBITS: Record<RiskLevel, number> = { high: 75, medium: 135, low: 190 }
const ZONES: Record<RiskLevel, number> = { high: 105, medium: 163, low: 215 }
const ZONE_FILL: Record<RiskLevel, string> = {
  high: 'fill-accent/15',
  medium: 'fill-warning/15',
  low: 'fill-success/10',
}
const SHIFTS: Record<RiskLevel, number> = { high: 0.5, medium: 0.25, low: 0.35 }
const LABEL_GAP = (50 * Math.PI) / 180
const NODE_RADIUS = 9
const ARC_RADIUS = 15
const ARC_LENGTH = 2 * Math.PI * ARC_RADIUS

type Placed = {
  org: Organisation
  x: number
  y: number
}

function placeOnOrbits(orgs: Organisation[]): Placed[] {
  return LEVELS.flatMap((level) => {
    const onRing = orgs.filter((org) => riskLevel(org.risk) === level)

    return onRing.map((org, index) => {
      const share = (index + SHIFTS[level]) / onRing.length
      const angle = -Math.PI / 2 + LABEL_GAP / 2 + share * (2 * Math.PI - LABEL_GAP)
      return {
        org,
        x: CENTER + ORBITS[level] * Math.cos(angle),
        y: CENTER + ORBITS[level] * Math.sin(angle),
      }
    })
  })
}

function highestRisk(orgs: Organisation[]): Organisation | undefined {
  return orgs.reduce<Organisation | undefined>((best, org) => (!best || org.risk > best.risk ? org : best), undefined)
}

export function OrbitPage() {
  const { t } = useTranslation()
  const placed = placeOnOrbits(ORGANISATIONS)
  const [selectedId, setSelectedId] = useState(() => highestRisk(ORGANISATIONS)?.id)
  const selected = ORGANISATIONS.find((org) => org.id === selectedId)

  function handleKey(event: KeyboardEvent, org: Organisation) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setSelectedId(org.id)
    }
  }

  return (
    <>
      <PageHeader title={t('orbit.title')} subtitle={t('orbit.subtitle')} />

      <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1fr)_15rem] md:items-start">
        <div>
          <svg
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            className="mx-auto w-full max-w-md overflow-visible"
            role="group"
            aria-label={t('orbit.title')}
          >
            {[...LEVELS].reverse().map((level) => (
              <g key={level}>
                <circle cx={CENTER} cy={CENTER} r={ZONES[level]} className="fill-bg" />
                <circle cx={CENTER} cy={CENTER} r={ZONES[level]} className={cn(ZONE_FILL[level], 'stroke-border')} />
              </g>
            ))}

            {LEVELS.map((level) => (
              <text
                key={level}
                x={CENTER}
                y={CENTER - ZONES[level] + 16}
                textAnchor="middle"
                className="fill-muted font-mono text-[11px] tracking-widest uppercase"
              >
                {t(`risk.${level}`)}
              </text>
            ))}

            <circle cx={CENTER} cy={CENTER} r={24} className="fill-fg" />
            <text x={CENTER} y={CENTER + 4} textAnchor="middle" className="fill-bg font-mono text-[10px] uppercase">
              {t('orbit.you')}
            </text>

            {placed.map(({ org, x, y }) => {
              const { state } = org
              const isSelected = org.id === selectedId
              const left = state.kind === 'pending' ? daysLeft(state.sentAt) : 0
              const progress = state.kind === 'pending'
                ? Math.min(Math.max(daysSince(state.sentAt), 0), LEGAL_DELAY_DAYS) / LEGAL_DELAY_DAYS
                : 0

              return (
                <g
                  key={org.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={t('orbit.nodeLabel', { site: org.site, risk: org.risk, status: statusLabel(state, t) })}
                  onClick={() => setSelectedId(org.id)}
                  onKeyDown={(event) => handleKey(event, org)}
                  className={cn('group cursor-pointer outline-none', state.kind === 'erased' && 'opacity-70')}
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={ARC_RADIUS + 6}
                    className={cn(
                      'fill-transparent stroke-fg',
                      isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-40 group-focus-visible:opacity-100',
                    )}
                    strokeWidth={1.5}
                    strokeDasharray={isSelected ? undefined : '3 3'}
                  />

                  {state.kind === 'pending' && (
                    <>
                      <circle cx={x} cy={y} r={ARC_RADIUS} className="fill-none stroke-border" strokeWidth={3} />
                      <circle
                        cx={x}
                        cy={y}
                        r={ARC_RADIUS}
                        className={cn('fill-none', left < 0 ? 'stroke-accent' : 'stroke-fg')}
                        strokeWidth={3}
                        strokeDasharray={`${progress * ARC_LENGTH} ${ARC_LENGTH}`}
                        transform={`rotate(-90 ${x} ${y})`}
                      />
                      <circle cx={x} cy={y} r={NODE_RADIUS - 2} className="fill-fg" />
                    </>
                  )}

                  {state.kind === 'todo' && (
                    <circle cx={x} cy={y} r={NODE_RADIUS} className="fill-bg stroke-fg" strokeWidth={2} />
                  )}

                  {state.kind === 'erased' && (
                    <>
                      <circle cx={x} cy={y} r={NODE_RADIUS} className="fill-bg stroke-success" strokeWidth={2} />
                      <path
                        d={`M ${x - 4} ${y} l 3 3 l 5 -6`}
                        className="fill-none stroke-success"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </>
                  )}

                  <text
                    x={x}
                    y={y + ARC_RADIUS + 14}
                    textAnchor="middle"
                    paintOrder="stroke"
                    strokeWidth={3}
                    strokeLinejoin="round"
                    className={cn('stroke-bg font-mono text-[12px]', isSelected ? 'fill-fg' : 'fill-muted group-hover:fill-fg')}
                  >
                    {org.site}
                  </text>

                  {state.kind === 'pending' && (
                    <text
                      x={x}
                      y={y + ARC_RADIUS + 28}
                      textAnchor="middle"
                      paintOrder="stroke"
                      strokeWidth={3}
                      strokeLinejoin="round"
                      className={cn('stroke-bg font-mono text-[11px] tabular-nums', left < 0 ? 'fill-accent' : 'fill-warning')}
                    >
                      {left < 0 ? t('status.overdue') : t('status.daysLeft', { count: left })}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>

          <ul className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 font-mono text-xs text-muted">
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

        {selected && <DetailPanel org={selected} />}
      </div>
    </>
  )
}

function LegendItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">{children}</svg>
      {label}
    </li>
  )
}

function DetailPanel({ org }: { org: Organisation }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { state } = org

  return (
    <aside aria-live="polite" className="border-t border-fg pt-6 md:border-t-0 md:border-l md:border-border md:pt-0 md:pl-6">
      <h2 className="font-mono text-xl">{org.site}</h2>
      <p className="mt-1 font-mono text-xs text-muted">
        {org.domain} · {t(`types.${org.type}`)}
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
