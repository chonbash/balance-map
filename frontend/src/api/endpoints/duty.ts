import { apiFetch } from '../client'

export type DutyInboxItem = {
  map_id: string
  ris_code: string
  fqdn: string
  port: number
  version_id: string
  version_number: number
  status: string
  submitted_at: string | null
  current_applied_version_id: string | null
}

export type DutyInboxResponse = {
  items: DutyInboxItem[]
}

export async function getDutyInbox(): Promise<DutyInboxResponse> {
  return apiFetch<DutyInboxResponse>('/duty/inbox')
}
