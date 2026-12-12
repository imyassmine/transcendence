import { useCallback } from 'react'

import type { Organisation, OrgState } from '../data/organisations'
import { api } from './api'
import type { FoundOrganisation } from './findings'
import { useLoaded } from './useLoaded'

const ENDPOINT = '/api/v1/organisations'
const PAGE = 100

function stateOf(org: FoundOrganisation): OrgState {
  if (org.requested_at && org.erased_at) {
    return { kind: 'erased', sentAt: org.requested_at, erasedAt: org.erased_at }
  }
  if (org.requested_at) return { kind: 'pending', sentAt: org.requested_at }
  return { kind: 'todo' }
}

export function toOrganisation(org: FoundOrganisation): Organisation {
  return {
    id: org.id,
    site: org.site,
    domain: org.domain,
    type: org.type,
    risk: org.risk,
    found: org.found,
    signals: org.signals,
    emails: org.emails,
    marketing: org.marketing,
    firstSeen: org.first_seen,
    lastSeen: org.last_seen,
    state: stateOf(org),
  }
}

export async function fetchOrganisation(id: string): Promise<Organisation> {
  return toOrganisation(await api.get<FoundOrganisation>(`${ENDPOINT}/${id}`))
}

export async function requestErasure(id: string): Promise<Organisation> {
  return toOrganisation(await api.post<FoundOrganisation>(`${ENDPOINT}/${id}/request`, {}))
}

export async function confirmErasure(id: string): Promise<Organisation> {
  return toOrganisation(await api.post<FoundOrganisation>(`${ENDPOINT}/${id}/erased`, {}))
}

async function fetchAll(): Promise<Organisation[]> {
  const all: Organisation[] = []
  for (let offset = 0; ; offset += PAGE) {
    const page = await api.get<{ items: FoundOrganisation[]; total: number }>(
      `${ENDPOINT}?limit=${PAGE}&offset=${offset}&sort=risk&order=desc`,
    )
    all.push(...page.items.map(toOrganisation))
    if (all.length >= page.total || page.items.length === 0) return all
  }
}

export function useOrganisations() {
  return useLoaded(fetchAll)
}

export function useOrganisation(id: string) {
  const load = useCallback(() => fetchOrganisation(id), [id])
  return useLoaded(load)
}
