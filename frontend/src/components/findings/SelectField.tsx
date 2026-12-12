import { useId, type SelectHTMLAttributes } from 'react'

import { cn } from '../../utils/cn'
import { LABEL_CLASS } from '../../utils/findings'

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string
}

export function SelectField({
  label,
  className,
  children,
  ...rest
}: SelectFieldProps) {
  const id = useId()

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
      </label>
      <select
        id={id}
        className={cn(
          'h-10 rounded-box border border-border bg-surface px-3 text-sm',
          'outline-none focus:border-fg',
          className,
        )}
        {...rest}
      >
        {children}
      </select>
    </div>
  )
}
