import { apiFetch } from '../client'

/** Элемент очереди `GET /moderation/inbox` (см. backend `moderation.py`). */
export type ModerationInboxItem = {
  map_id: string
  version_id: string
  ris_code: string
  fqdn: string
  port: number
  version_number: number
  status: string
  submitted_at: string | null
}

export type ModerationInboxResponse = {
  items: ModerationInboxItem[]
}

export async function getModerationInbox(): Promise<ModerationInboxResponse> {
  return apiFetch<ModerationInboxResponse>('/moderation/inbox')
}
