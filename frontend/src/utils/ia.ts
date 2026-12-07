import type { Letter } from '../data/letters'
import type { Organisation } from '../data/organisations'
import { api, ApiError } from './api'
import type { User } from './auth'

const IA = '/api/v1/ia'

export type DeletionLink = {
  domain: string
  service: string | null
  url: string | null
  verified: boolean
  contact_email: string | null
  reason: string
  cached: boolean
}

export function findDeletionLink(account: string, service: string) {
  const query = new URLSearchParams({ account, service })
  return api.get<DeletionLink>(`${IA}/link?${query}`)
}

type AiGround = 'no_longer_needed' | 'consent_withdrawn' | 'objection' | 'unlawful'

type AiLetterRequest = {
  full_name: string
  account_email: string
  service_name: string
  domain: string | null
  grounds: AiGround[]
  data_public: boolean
  breached: boolean
}

export function aiLetterRequest(org: Organisation, user: User): AiLetterRequest {
  const grounds: AiGround[] = ['consent_withdrawn']
  if (org.type === 'broker') grounds.push('objection')

  return {
    full_name: user.name,
    account_email: user.email,
    service_name: org.site,
    domain: org.domain,
    grounds,
    data_public: org.type === 'search' || org.type === 'social',
    breached: org.type === 'breach',
  }
}

type LetterMeta = Pick<Letter, 'subject' | 'recipient_email' | 'contact_url'>

type StreamEvent =
  | ({ type: 'meta' } & LetterMeta)
  | { type: 'delta'; text: string }
  | { type: 'done' | 'replace'; letter: Letter }

type StreamHandlers = {
  onMeta: (meta: LetterMeta) => void
  onDelta: (text: string) => void
}

export async function streamLetter(req: AiLetterRequest, handlers: StreamHandlers, signal: AbortSignal): Promise<Letter> {
  const response = await fetch(`${IA}/letter`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
    credentials: 'include',
    signal,
  })

  if (!response.ok || !response.body) {
    throw new ApiError(response.status, (await response.text()) || response.statusText)
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''

  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value

    let end = buffer.indexOf('\n\n')
    while (end !== -1) {
      const block = buffer.slice(0, end)
      buffer = buffer.slice(end + 2)
      end = buffer.indexOf('\n\n')

      const data = block
        .split('\n')
        .filter((line) => line.startsWith('data: '))
        .map((line) => line.slice('data: '.length))
        .join('\n')
      if (!data) continue

      const event = JSON.parse(data) as StreamEvent
      if (event.type === 'meta') handlers.onMeta(event)
      else if (event.type === 'delta') handlers.onDelta(event.text)
      else return event.letter
    }
  }

  throw new Error('letter stream ended without a letter')
}
