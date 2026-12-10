import type { Category } from '../utils/findings'

export type OrgState =
  | { kind: 'todo' }
  | { kind: 'pending'; sentAt: string }
  | { kind: 'erased'; sentAt: string; erasedAt: string }

export type Organisation = {
  id: string
  site: string
  domain: string
  type: Category
  risk: number
  found: string[]
  signals: string[]
  emails: number
  marketing: boolean
  firstSeen: string
  lastSeen: string
  state: OrgState
}

export type RiskLevel = 'high' | 'medium' | 'low'

export function riskLevel(risk: number): RiskLevel {
  if (risk >= 70) return 'high'
  if (risk >= 40) return 'medium'
  return 'low'
}
