import { useTranslation } from 'react-i18next'

import { riskLevel } from '../../data/organisations'
import { LEVEL_FILL } from '../../utils/findings'
import { cn } from '../../utils/cn'

export function RiskBadge({ value }: { value: number }) {
  const { t } = useTranslation()
  const level = riskLevel(value)

  return (
    <span className="inline-flex items-center gap-2 font-mono tabular-nums">
      <span
        className={cn('size-2 shrink-0', LEVEL_FILL[level])}
        aria-hidden="true"
      />
      {value}
      <span className="sr-only">{t(`risk.${level}`)}</span>
    </span>
  )
}
