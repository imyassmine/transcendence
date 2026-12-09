import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { BarList, type Bar } from '../components/findings/BarList'
import { RiskBadge } from '../components/findings/RiskBadge'
import { ScanPanel } from '../components/findings/ScanPanel'
import { Card } from '../components/ui/Card'
import { PageHeader, SectionTitle } from '../components/ui/PageHeader'
import { cn } from '../utils/cn'
import {
  LABEL_CLASS,
  LEVELS,
  LEVEL_FILL,
  fetchSummary,
  type Summary,
} from '../utils/findings'

function Charts({ summary }: { summary: Summary }) {
  const { t } = useTranslation('findings')

  const kpis = [
    { key: 'total', value: summary.total },
    { key: 'high', value: summary.levels.high },
    { key: 'average', value: summary.average_risk },
    { key: 'dormant', value: summary.dormant },
  ]
  const levelBars: Bar[] = LEVELS.map((level) => ({
    key: level,
    label: t(`risk.${level}`, { ns: 'translation' }),
    value: summary.levels[level],
    fill: LEVEL_FILL[level],
  }))
  const typeBars: Bar[] = summary.types.map((item) => ({
    key: item.type,
    label: t(`categories.${item.type}`),
    value: item.count,
    note: t('dashboard.average', { value: item.average_risk }),
  }))
  const yearBars: Bar[] = summary.years.map((item) => ({
    key: String(item.year),
    label: String(item.year),
    value: item.count,
  }))

  return (
    <>
      <dl className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        {kpis.map(({ key, value }) => (
          <Card key={key} className="p-4">
            <dt className={LABEL_CLASS}>{t(`dashboard.kpi.${key}`)}</dt>
            <dd className="mt-2 font-mono text-3xl tabular-nums">{value}</dd>
          </Card>
        ))}
      </dl>

      <div className="mt-10 grid gap-10 md:grid-cols-2">
        <section>
          <SectionTitle>{t('dashboard.sections.levels')}</SectionTitle>
          <div className="mt-4">
            <BarList bars={levelBars} />
          </div>
        </section>

        <section>
          <SectionTitle>{t('dashboard.sections.types')}</SectionTitle>
          <div className="mt-4">
            <BarList bars={typeBars} />
          </div>
        </section>

        <section>
          <SectionTitle>{t('dashboard.sections.years')}</SectionTitle>
          <div className="mt-4">
            <BarList bars={yearBars} />
          </div>
        </section>

        <section>
          <SectionTitle>{t('dashboard.sections.top')}</SectionTitle>
          <ul className="mt-4 flex flex-col">
            {summary.top.map((org) => (
              <li
                key={org.id}
                className={cn(
                  'flex items-center justify-between gap-3',
                  'border-b border-border py-3 text-sm',
                )}
              >
                <span>
                  <span className="font-medium">{org.site}</span>
                  <span className="ml-2 text-muted">
                    {t(`categories.${org.type}`)}
                  </span>
                </span>
                <RiskBadge value={org.risk} />
              </li>
            ))}
          </ul>
          <Link
            to="/search"
            className="mt-4 inline-block text-sm underline underline-offset-4"
          >
            {t('dashboard.seeAll')}
          </Link>
        </section>
      </div>
    </>
  )
}

export function DashboardPage() {
  const { t } = useTranslation('findings')
  const [summary, setSummary] = useState<Summary | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    fetchSummary()
      .then((data) => {
        setSummary(data)
        setFailed(false)
      })
      .catch(() => setFailed(true))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <>
      <PageHeader
        title={t('dashboard.title')}
        subtitle={t('dashboard.subtitle')}
      />
      <ScanPanel onFinished={load} />

      {failed && (
        <p role="alert" className="mt-6 text-sm text-accent">
          {t('dashboard.loadError')}
        </p>
      )}

      {summary?.total === 0 && (
        <p className="mt-10 text-muted">{t('dashboard.empty')}</p>
      )}

      {summary && summary.total > 0 && <Charts summary={summary} />}
    </>
  )
}
