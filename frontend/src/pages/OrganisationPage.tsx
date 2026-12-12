import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { SectionTitle } from '../components/ui/PageHeader'
import { Button } from '../components/ui/Button'
import { RiskMeter } from '../components/ui/RiskMeter'
import { DeadlineBar, StatusTag } from '../components/ui/StatusTag'
import { LoadError, Loading } from '../components/ui/LoadState'
import type { Organisation } from '../data/organisations'
import { ApiError } from '../utils/api'
import { addDays, formatDate, LEGAL_DELAY_DAYS } from '../utils/dates'
import { findDeletionLink, type DeletionLink } from '../utils/ia'
import { confirmErasure, useOrganisation } from '../utils/organisations'
import { NotFoundPage } from './NotFoundPage'

export function OrganisationPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { id = '' } = useParams()
  const [loaded, reload] = useOrganisation(id)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  if (loaded.status === 'loading') return <Loading />
  if (loaded.status === 'missing') return <NotFoundPage />
  if (loaded.status === 'error') return <LoadError onRetry={reload} />

  const org = loaded.data
  const { state } = org

  async function markErased() {
    setBusy(true)
    setFailed(false)
    try {
      await confirmErasure(org.id)
      reload()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Link to="/" className="font-mono text-xs text-muted hover:text-fg">
        ← {t('nav.dossier')}
      </Link>

      <h1 className="mt-4 font-mono text-3xl">{org.site}</h1>
      <p className="mt-1 font-mono text-sm text-muted">
        {org.domain} · {t(`findings:categories.${org.type}`)}
      </p>

      <dl className="mt-10 grid grid-cols-1 gap-6 border-t border-fg pt-6 sm:grid-cols-2">
        <Field label={t('organisation.risk')}>
          <RiskMeter value={org.risk} />
        </Field>
        <Field label={t('organisation.status')}>
          <StatusTag state={state} />
        </Field>
      </dl>

      <section className="mt-12">
        <SectionTitle>{t('organisation.dataFound', { count: org.found.length })}</SectionTitle>
        <ul>
          {org.found.map((kind) => (
            <li key={kind} className="border-b border-border py-3 text-sm">
              {t(`dataKinds.${kind}`)}
            </li>
          ))}
        </ul>
      </section>

      {state.kind !== 'erased' && <DeletionLinkSection key={org.id} org={org} />}

      <section className="mt-12">
        <SectionTitle>{t('organisation.erasure')}</SectionTitle>

        {state.kind === 'todo' && (
          <div className="mt-4 flex flex-col items-start gap-4">
            <p className="text-sm text-muted">{t('organisation.todoText', { days: LEGAL_DELAY_DAYS })}</p>
            <Button onClick={() => navigate(`/requests/${org.id}`)}>{t('organisation.start')}</Button>
          </div>
        )}

        {state.kind === 'pending' && (
          <div className="mt-4 flex flex-col items-start gap-4">
            <p className="text-sm text-muted">
              {t('organisation.pendingText', {
                sent: formatDate(state.sentAt, i18n.language),
                deadline: formatDate(addDays(state.sentAt, LEGAL_DELAY_DAYS), i18n.language),
              })}
            </p>
            <DeadlineBar sentAt={state.sentAt} />
            <div className="flex flex-wrap items-center gap-4">
              <Link to={`/requests/${org.id}`} className="font-mono text-xs underline underline-offset-4 hover:text-accent">
                {t('organisation.viewRequest')} →
              </Link>
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => void markErased()}>
                {t('organisation.markErased')}
              </Button>
            </div>
            {failed && <p role="alert" className="text-xs text-accent">{t('common.error')}</p>}
          </div>
        )}

        {state.kind === 'erased' && (
          <p className="mt-4 text-sm text-muted">
            {t('organisation.erasedText', { date: formatDate(state.erasedAt, i18n.language) })}
          </p>
        )}
      </section>
    </>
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

type LinkView =
  | { status: 'loading' | 'none' | 'error' }
  | { status: 'found'; link: DeletionLink; url: string }

function isWebUrl(url: string | null): url is string {
  return url !== null && /^https?:\/\//i.test(url)
}

function DeletionLinkSection({ org }: { org: Organisation }) {
  const { t } = useTranslation()
  const [view, setView] = useState<LinkView>({ status: 'loading' })

  useEffect(() => {
    let current = true

    findDeletionLink(org.domain, org.site)
      .then((link) => {
        if (!current) return
        setView(isWebUrl(link.url) ? { status: 'found', link, url: link.url } : { status: 'none' })
      })
      .catch((error: unknown) => {
        if (!current) return
        setView({ status: error instanceof ApiError && error.status === 422 ? 'none' : 'error' })
      })

    return () => {
      current = false
    }
  }, [org])

  return (
    <section className="mt-12">
      <SectionTitle>{t('organisation.link.title')}</SectionTitle>

      <div className="mt-4 text-sm" aria-live="polite">
        {view.status === 'loading' && (
          <p className="font-mono text-xs text-muted">{t('organisation.link.searching')}</p>
        )}

        {view.status === 'found' && (
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={view.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono break-all underline underline-offset-4 hover:text-accent"
            >
              {view.url}
            </a>
            {view.link.verified && (
              <span className="font-mono text-xs text-success uppercase">{t('organisation.link.verified')}</span>
            )}
          </div>
        )}

        {view.status === 'none' && <p className="text-muted">{t('organisation.link.none')}</p>}

        {view.status === 'error' && <p className="text-muted">{t('organisation.link.error')}</p>}
      </div>
    </section>
  )
}
