import { useTranslation } from 'react-i18next'

import { cn } from '../../utils/cn'
import {
  CATEGORIES,
  DEFAULT_FILTERS,
  LABEL_CLASS,
  LEVELS,
  SORT_KEYS,
  hasActiveFilters,
  type Category,
  type Filters,
  type Level,
  type SortKey,
  type SortOrder,
} from '../../utils/findings'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { SelectField } from './SelectField'

type FilterBarProps = {
  filters: Filters
  onChange: (filters: Filters) => void
}

export function FilterBar({ filters, onChange }: FilterBarProps) {
  const { t } = useTranslation('findings')

  function set<K extends keyof Filters>(key: K, value: Filters[K]) {
    onChange({ ...filters, [key]: value })
  }

  function toggle(type: Category) {
    const types = filters.types.includes(type)
      ? filters.types.filter((item) => item !== type)
      : [...filters.types, type]
    set('types', types)
  }

  function reset() {
    onChange({
      ...DEFAULT_FILTERS,
      sort: filters.sort,
      order: filters.order,
    })
  }

  return (
    <form
      role="search"
      aria-label={t('search.title')}
      onSubmit={(event) => event.preventDefault()}
      className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4"
    >
      <div className="col-span-2">
        <TextField
          type="search"
          label={t('search.fields.q')}
          placeholder={t('search.placeholder')}
          value={filters.q}
          onChange={(event) => set('q', event.target.value)}
        />
      </div>

      <SelectField
        label={t('search.fields.sort')}
        value={filters.sort}
        onChange={(event) => set('sort', event.target.value as SortKey)}
      >
        {SORT_KEYS.map((key) => (
          <option key={key} value={key}>
            {t(`search.sorts.${key}`)}
          </option>
        ))}
      </SelectField>

      <SelectField
        label={t('search.fields.order')}
        value={filters.order}
        onChange={(event) => set('order', event.target.value as SortOrder)}
      >
        <option value="desc">{t('search.orders.desc')}</option>
        <option value="asc">{t('search.orders.asc')}</option>
      </SelectField>

      <SelectField
        label={t('search.fields.level')}
        value={filters.level}
        onChange={(event) => set('level', event.target.value as Level | '')}
      >
        <option value="">{t('search.any')}</option>
        {LEVELS.map((level) => (
          <option key={level} value={level}>
            {t(`risk.${level}`, { ns: 'translation' })}
          </option>
        ))}
      </SelectField>

      <TextField
        type="number"
        min={0}
        max={100}
        inputMode="numeric"
        label={t('search.fields.min')}
        value={filters.minRisk}
        onChange={(event) => set('minRisk', event.target.value)}
      />

      <TextField
        type="number"
        min={0}
        max={100}
        inputMode="numeric"
        label={t('search.fields.max')}
        value={filters.maxRisk}
        onChange={(event) => set('maxRisk', event.target.value)}
      />

      <div className="flex items-end">
        <Button
          variant="ghost"
          disabled={!hasActiveFilters(filters)}
          onClick={reset}
        >
          {t('search.reset')}
        </Button>
      </div>

      <TextField
        type="date"
        label={t('search.fields.from')}
        value={filters.seenFrom}
        onChange={(event) => set('seenFrom', event.target.value)}
      />

      <TextField
        type="date"
        label={t('search.fields.to')}
        value={filters.seenTo}
        onChange={(event) => set('seenTo', event.target.value)}
      />

      <fieldset className="col-span-2 md:col-span-4">
        <legend className={LABEL_CLASS}>{t('search.fields.type')}</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {CATEGORIES.map((type) => {
            const active = filters.types.includes(type)

            return (
              <button
                key={type}
                type="button"
                aria-pressed={active}
                onClick={() => toggle(type)}
                className={cn(
                  'h-7 rounded-box border px-3 text-xs transition-colors',
                  active
                    ? 'border-fg bg-fg text-bg'
                    : 'border-border text-muted hover:text-fg',
                )}
              >
                {t(`categories.${type}`)}
              </button>
            )
          })}
        </div>
      </fieldset>
    </form>
  )
}
