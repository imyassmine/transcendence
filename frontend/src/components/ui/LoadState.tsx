import { useTranslation } from 'react-i18next'

import { Button } from './Button'

export function Loading() {
  const { t } = useTranslation()
  return (
    <p role="status" className="mt-10 font-mono text-sm text-muted">
      {t('common.loading')}
    </p>
  )
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <div role="alert" className="mt-10 flex flex-col items-start gap-3">
      <p className="text-sm text-accent">{t('common.error')}</p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {t('common.retry')}
      </Button>
    </div>
  )
}
