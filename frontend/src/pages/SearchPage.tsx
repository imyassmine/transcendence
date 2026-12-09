import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { FilterBar } from '../components/findings/FilterBar'
import { RiskBadge } from '../components/findings/RiskBadge'
import { Button } from '../components/ui/Button'
import { PageHeader } from '../components/ui/PageHeader'
import { cn } from '../utils/cn'
import { formatDate } from '../utils/dates'
import {
  DEFAULT_FILTERS,
  LABEL_CLASS,
  PAGE_SIZE,
  downloadExport,
  hasActiveFilters,
  searchOrganisations,
  type ExportFormat,
  type Filters,
  type OrganisationPage,
} from '../utils/findings'

const DEBOUNCE_MS = 300
const EXPORT_FORMATS: ExportFormat[] = ['csv', 'json']

type Status = 'loading' | 'ready' | 'error'

export function SearchPage() {
  const { t, i18n } = useTranslation('findings')
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [offset, setOffset] = useState(0)
  const [page, setPage] = useState<OrganisationPage | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [exporting, setExporting] = useState(false)
  const [exportFailed, setExportFailed] = useState(false)

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      setStatus('loading')
      searchOrganisations(filters, offset)
        .then((result) => {
          if (!active) return
          setPage(result)
          setStatus('ready')
        })
        .catch(() => {
          if (active) setStatus('error')
        })
    }, DEBOUNCE_MS)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [filters, offset])

  function changeFilters(next: Filters) {
    setFilters(next)
    setOffset(0)
  }

  async function exportAs(format: ExportFormat) {
    setExporting(true)
    setExportFailed(false)
    try {
      await downloadExport(filters, format)
    } catch {
      setExportFailed(true)
    } finally {
      setExporting(false)
    }
  }

  const total = page?.total ?? 0
  const shown = page?.items.length ?? 0
  const start = page?.offset ?? 0
  const from = shown === 0 ? 0 : start + 1
  const to = start + shown
  const loading = status === 'loading'

  return (
    <>
      <PageHeader title={t('search.title')} subtitle={t('search.subtitle')} />
      <FilterBar filters={filters} onChange={changeFilters} />

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="font-mono text-sm">
          {page && t('search.results', { count: total })}
        </p>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted uppercase">
            {t('search.export.label')}
          </span>
          {EXPORT_FORMATS.map((format) => (
            <Button
              key={format}
              variant="secondary"
              size="sm"
              disabled={exporting || total === 0}
              onClick={() => void exportAs(format)}
            >
              {t(`search.export.${format}`)}
            </Button>
          ))}
        </div>
      </div>

      {exportFailed && (
        <p role="alert" className="mt-3 text-sm text-accent">
          {t('search.export.failed')}
        </p>
      )}

      {status === 'error' && (
        <p role="alert" className="mt-6 text-sm text-accent">
          {t('search.loadError')}
        </p>
      )}

      {status === 'ready' && total === 0 && (
        <p className="mt-6 text-muted">
          {hasActiveFilters(filters) ? (
            t('search.none')
          ) : (
            <>
              {t('search.noData')}{' '}
              <Link to="/dashboard" className="underline underline-offset-4">
                {t('dashboard.title')}
              </Link>
            </>
          )}
        </p>
      )}

      {page && page.items.length > 0 && (
        <div
          aria-busy={loading}
          className={cn('mt-4 overflow-x-auto', loading && 'opacity-60')}
        >
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr
                className={cn(
                  'border-b border-border text-left',
                  LABEL_CLASS,
                )}
              >
                <th className="py-2 pr-3 font-normal">
                  {t('search.columns.organisation')}
                </th>
                <th className="py-2 pr-3 font-normal">
                  {t('search.columns.type')}
                </th>
                <th className="py-2 pr-3 font-normal">
                  {t('search.columns.score')}
                </th>
                <th className="hidden py-2 pr-3 font-normal md:table-cell">
                  {t('search.columns.data')}
                </th>
                <th className="py-2 pr-3 font-normal">
                  {t('search.columns.emails')}
                </th>
                <th className="py-2 pr-3 font-normal">
                  {t('search.columns.last')}
                </th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((org) => (
                <tr key={org.id} className="border-b border-border align-top">
                  <td className="py-3 pr-3">
                    <div className="font-medium">{org.site}</div>
                    <div className="mt-0.5 text-xs text-muted">
                      <span className="font-mono">{org.domain}</span>
                      {org.signals.length > 0 &&
                        ` · ${org.signals
                          .map((signal) => t(`signals.${signal}`))
                          .join(', ')}`}
                    </div>
                  </td>
                  <td className="py-3 pr-3 text-muted">
                    {t(`categories.${org.type}`)}
                  </td>
                  <td className="py-3 pr-3">
                    <RiskBadge value={org.risk} />
                  </td>
                  <td
                    className={cn(
                      'hidden max-w-56 py-3 pr-3 text-xs text-muted',
                      'md:table-cell',
                    )}
                  >
                    {org.found
                      .map((kind) =>
                        t(`dataKinds.${kind}`, { ns: 'translation' }),
                      )
                      .join(', ')}
                  </td>
                  <td className="py-3 pr-3 font-mono tabular-nums">
                    {org.emails}
                  </td>
                  <td className="py-3 whitespace-nowrap text-muted">
                    {formatDate(org.last_seen, i18n.language)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {total > PAGE_SIZE && (
        <nav
          aria-label={t('search.pagination')}
          className="mt-6 flex items-center justify-between"
        >
          <span className="font-mono text-xs text-muted">
            {t('search.range', { from, to, total })}
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={offset === 0 || loading}
              onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
            >
              {t('search.prev')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={offset + PAGE_SIZE >= total || loading}
              onClick={() => setOffset(offset + PAGE_SIZE)}
            >
              {t('search.next')}
            </Button>
          </div>
        </nav>
      )}
    </>
  )
}
