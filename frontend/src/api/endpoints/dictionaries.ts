import { apiFetch } from '../client'

export type DictionarySummary = {
  code: string
  name: string
  version: number
}

export type DictionariesListResponse = {
  items: DictionarySummary[]
}

export async function listDictionaries(): Promise<DictionariesListResponse> {
  return apiFetch<DictionariesListResponse>('/dictionaries')
}

export type DictionaryItemDto = {
  key: string
  value: string
  sort_order: number
  is_active: boolean
}

export type DictionaryItemsResponse = {
  dictionary: { code: string; version: number }
  items: DictionaryItemDto[]
}

export async function getDictionaryItems(code: string): Promise<DictionaryItemsResponse> {
  return apiFetch<DictionaryItemsResponse>(`/dictionaries/${encodeURIComponent(code)}/items`)
}

export async function createDictionary(body: {
  code: string
  name: string
}): Promise<{ id: string }> {
  return apiFetch<{ id: string }>('/dictionaries', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function putDictionaryItems(
  code: string,
  items: DictionaryItemDto[],
): Promise<void> {
  await apiFetch<unknown>(`/dictionaries/${encodeURIComponent(code)}/items`, {
    method: 'PUT',
    body: JSON.stringify({ items }),
  })
}
