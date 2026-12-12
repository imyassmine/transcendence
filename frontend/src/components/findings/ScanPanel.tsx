import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'

import { formatDate } from '../../utils/dates'
import { CONNECT_URL, fetchLatestScan, type Scan } from '../../utils/findings'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

const POLL_MS = 2000

export function ScanPanel({ onFinished }: { onFinished: () => void }) {
  const { t, i18n } = useTranslation('findings')
  const [params] = useSearchParams()
  const [scan, setScan] = useState<Scan | null>(null)
  const wasRunning = useRef(false)

  useEffect(() => {
    let active = true
    let timer: number | undefined

    async function refresh() {
      let latest: Scan | null
      try {
        latest = await fetchLatestScan()
      } catch {
        if (active && wasRunning.current) {
          timer = window.setTimeout(refresh, POLL_MS)
        }
        return
      }
      if (!active) return
      setScan(latest)
      const running = latest?.status === 'running'
      if (wasRunning.current && !running) onFinished()
      wasRunning.current = running
      if (running) timer = window.setTimeout(refresh, POLL_MS)
    }

    void refresh()
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [onFinished])

  const running = scan?.status === 'running'
  const failed = scan?.status === 'failed'
  const errorCode = failed
    ? (scan.error ?? 'scan_failed')
    : params.get('scan_error')

  function statusLine(): string {
    if (!scan) return ''
    if (scan.status === 'running') return t('scan.running')
    if (scan.status === 'failed') return t('scan.failed')
    const date = formatDate(
      scan.finished_at ?? scan.started_at,
      i18n.language,
    )
    return [
      t('scan.last', { date }),
      t('scan.stats', {
        messages: scan.messages_scanned,
        found: scan.organisations_found,
      }),
      t('scan.new', { count: scan.organisations_new }),
    ].join(' · ')
  }

  return (
    <Card className="mt-8 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <h2 className="font-mono text-xs tracking-widest uppercase">
            {t('scan.title')}
          </h2>
          <p className="mt-2 text-sm text-muted">
            {t('scan.intro')} {t('scan.keep')}
          </p>
        </div>
        <Button
          disabled={running}
          onClick={() => window.location.assign(CONNECT_URL)}
        >
          {scan ? t('scan.again') : t('scan.start')}
        </Button>
      </div>

      <p role="status" className="mt-4 font-mono text-xs text-muted">
        {statusLine()}
      </p>

      {errorCode && (
        <p role="alert" className="mt-3 text-sm text-accent">
          {t(`scan.errors.${errorCode}`, {
            defaultValue: t('scan.errors.scan_failed'),
          })}
        </p>
      )}
    </Card>
  )
}
