import { ApiError, api } from './api'

export const CATEGORIES = [
  'social',
  'shopping',
  'finance',
  'streaming',
  'travel',
  'tech',
  'gaming',
  'news',
  'other',
] as const

export const LEVELS = ['high', 'medium', 'low'] as const

export const SORT_KEYS = [
  'risk',
  'site',
  'type',
  'first_seen',
  'last_seen',
  'emails',
] as const

export type Category = (typeof CATEGORIES)[number]
export type Level = (typeof LEVELS)[number]
export type SortKey = (typeof SORT_KEYS)[number]
export type SortOrder = 'asc' | 'desc'
export type ExportFormat = 'csv' | 'json'

export type FoundOrganisation = {
  id: string
  site: string
  domain: string
  type: Category
  risk: number
  found: string[]
  signals: string[]
  emails: number
  marketing: boolean
  first_seen: string
  last_seen: string
  requested_at: string | null
  erased_at: string | null
  status: 'todo' | 'pending' | 'erased'
}

export type OrganisationPage = {
  items: FoundOrganisation[]
  total: number
  limit: number
  offset: number
}

export type Scan = {
  id: string
  status: 'running' | 'completed' | 'failed'
  error: string | null
  messages_scanned: number
  organisations_found: number
  organisations_new: number
  started_at: string
  finished_at: string | null
}

export type Summary = {
  total: number
  average_risk: number
  dormant: number
  levels: Record<Level, number>
  types: { type: Category; count: number; average_risk: number }[]
  years: { year: number; count: number }[]
  top: FoundOrganisation[]
  last_scan: Scan | null
}

export type Filters = {
  q: string
  types: Category[]
  level: Level | ''
  minRisk: string
  maxRisk: string
  seenFrom: string
  seenTo: string
  sort: SortKey
  order: SortOrder
}

export const DEFAULT_FILTERS: Filters = {
  q: '',
  types: [],
  level: '',
  minRisk: '',
  maxRisk: '',
  seenFrom: '',
  seenTo: '',
  sort: 'risk',
  order: 'desc',
}

export const PAGE_SIZE = 20
export const LABEL_CLASS =
  'font-mono text-xs tracking-wide text-muted uppercase'
export const CONNECT_URL = '/api/v1/scans/connect'

export const LEVEL_FILL: Record<Level, string> = {
  high: 'bg-accent',
  medium: 'bg-warning',
  low: 'bg-success',
}

export function hasActiveFilters(filters: Filters): boolean {
  return (
    filters.q.trim() !== '' ||
    filters.types.length > 0 ||
    filters.level !== '' ||
    filters.minRisk !== '' ||
    filters.maxRisk !== '' ||
    filters.seenFrom !== '' ||
    filters.seenTo !== ''
  )
}

function clampRisk(value: string): string | null {
  const number = Number.parseFloat(value)
  if (Number.isNaN(number)) return null
  return String(Math.min(100, Math.max(0, Math.round(number))))
}

export function filterParams(filters: Filters): URLSearchParams {
  const params = new URLSearchParams()
  const text = filters.q.trim()
  if (text) params.set('q', text)
  for (const type of filters.types) params.append('type', type)
  if (filters.level) params.set('level', filters.level)
  const min = clampRisk(filters.minRisk)
  const max = clampRisk(filters.maxRisk)
  if (min !== null) params.set('min_risk', min)
  if (max !== null) params.set('max_risk', max)
  if (filters.seenFrom) params.set('seen_from', filters.seenFrom)
  if (filters.seenTo) params.set('seen_to', filters.seenTo)
  params.set('sort', filters.sort)
  params.set('order', filters.order)
  return params
}

export function searchOrganisations(filters: Filters, offset: number) {
  const params = filterParams(filters)
  params.set('limit', String(PAGE_SIZE))
  params.set('offset', String(offset))
  return api.get<OrganisationPage>(`/api/v1/organisations?${params}`)
}

export function fetchSummary() {
  return api.get<Summary>('/api/v1/analytics/summary')
}

export function fetchLatestScan() {
  return api.get<Scan | null>('/api/v1/scans/latest')
}

function fileName(response: Response, format: ExportFormat): string {
  const header = response.headers.get('Content-Disposition') ?? ''
  const match = /filename="([^"]+)"/.exec(header)
  return match?.[1] ?? `organisations.${format}`
}

export async function downloadExport(
  filters: Filters,
  format: ExportFormat,
): Promise<void> {
  const params = filterParams(filters)
  params.set('format', format)
  const response = await fetch(`/api/v1/organisations/export?${params}`, {
    credentials: 'include',
  })
  if (!response.ok) throw new ApiError(response.status, response.statusText)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(await response.blob())
  link.download = fileName(response, format)
  link.click()
  URL.revokeObjectURL(link.href)
}
