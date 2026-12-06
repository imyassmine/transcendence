import { useTranslation } from 'react-i18next'

import { GOOGLE_LOGIN_URL } from '../../utils/auth'

export function GoogleButton() {
  const { t } = useTranslation()

  return (
    <div className="mt-6 flex flex-col gap-6">
      <div className="flex items-center gap-3 font-mono text-xs tracking-widest text-muted uppercase">
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
        {t('auth.or')}
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
      </div>

      <a
        href={GOOGLE_LOGIN_URL}
        className="inline-flex h-10 w-full items-center justify-center rounded-box border border-fg px-4 text-sm font-medium text-fg transition-colors hover:bg-fg hover:text-bg"
      >
        {t('auth.google')}
      </a>
    </div>
  )
}
