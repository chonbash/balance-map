/**
 * Импорт .docx → предметная форма ТЗ (эвристики по таблицам и тексту, шаблон 3.3).
 */
import {
  defaultTzFormState,
  parseGslbMarksFromWordTemplateSegment,
  type TzFormState,
} from './tzSchema'
import { formStateToApiPayload } from '../features/maps/mapEditor/mapContentModel'

export type WordImportResult = {
  /** Состояние формы после импорта (подмешано к текущей структуре). */
  form: TzFormState
  import_report: Record<string, unknown>
}

const RX_IPV4 =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

function norm(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim()
}

function tableToRows(table: HTMLTableElement): string[][] {
  const rows: string[][] = []
  table.querySelectorAll('tr').forEach((tr) => {
    const cells: string[] = []
    tr.querySelectorAll('td, th').forEach((td) => {
      const raw = td.textContent ?? ''
      cells.push(raw.replace(/\s+/g, ' ').trim())
    })
    if (cells.some((c) => c.length > 0)) rows.push(cells)
  })
  return rows
}

function parseLeadingNumber(value: string): number | null {
  const m = value.match(/(\d+)/)
  if (!m) return null
  const n = Number.parseInt(m[1], 10)
  return Number.isFinite(n) ? n : null
}

function parseEmailAndName(value: string): { email: string; fullName: string } | null {
  const m = value.match(/([^\s@]+@[^\s@]+\.[^\s@]+)\s+(.+)/)
  if (!m) return null
  return { email: m[1].trim(), fullName: m[2].trim() }
}

function isMarked(token: string): boolean {
  return /\(\s*[xхv]\s*\)/i.test(token)
}

function parseSecurityZoneFromKey(rawKey: string): 'corporate_network' | 'internet' | 'corporate_and_internet' | null {
  const lower = rawKey.toLowerCase()
  if (
    /корпоративная сеть \+ интернет/i.test(lower) &&
    /\(\s*[xхv]\s*\)\s*корпоративная сеть \+ интернет/i.test(lower)
  ) {
    return 'corporate_and_internet'
  }
  const corpChunk = lower.match(/\([^)]*\)\s*корпоративная сеть/)
  const internetChunk = lower.match(/\([^)]*\)\s*интернет/)
  const corpChecked = corpChunk ? isMarked(corpChunk[0]) : false
  const internetChecked = internetChunk ? isMarked(internetChunk[0]) : false
  if (corpChecked && internetChecked) return 'corporate_and_internet'
  if (corpChecked) return 'corporate_network'
  if (internetChecked) return 'internet'
  return null
}

type TableKind =
  | 'kv'
  | 'virtual_servers'
  | 'pools'
  | 'monitors'
  | 'routing_rules'
  | 'traffic_modification_rules'
  | 'other'

function detectTableKind(rows: string[][]): TableKind {
  const firstRow = rows[0]?.join(' ').toLowerCase() ?? ''
  const whole = rows.flat().join(' ').toLowerCase()

  if (whole.includes('цод') && whole.includes('vip') && whole.includes('snat')) {
    return 'virtual_servers'
  }

  if (firstRow.includes('пулы балансировки')) return 'pools'
  if (firstRow.includes('проверка доступности серверов')) return 'monitors'
  if (firstRow.includes('правила маршрутизации')) return 'routing_rules'
  if (firstRow.includes('правила модификации')) return 'traffic_modification_rules'

  return 'kv'
}

function parseNumericOrEmpty(value: string): number | '' {
  const n = parseLeadingNumber(value)
  return n ?? ''
}

function tryParsePoolMemberRow(cells: string[]): TzFormState['pools']['members'][0] | null {
  if (cells.length < 9) return null
  const poolNumber = parseLeadingNumber(cells[0] ?? '')
  const serverIp = (cells[2] ?? '').trim()
  const serverFqdn = (cells[1] ?? '').trim()
  if (!poolNumber || !serverFqdn || !serverIp || !RX_IPV4.test(serverIp)) return null
  return {
    poolNumber,
    serverFqdn,
    serverIp,
    serverPort: parseNumericOrEmpty(cells[3] ?? ''),
    monitorNumber: parseNumericOrEmpty(cells[4] ?? ''),
    dataCenter: (cells[5] ?? '').trim(),
    additionalMonitorNumbers: (cells[6] ?? '').trim(),
    serverPriority: parseNumericOrEmpty(cells[7] ?? ''),
    loadBalancingMethod: (cells[8] ?? '').trim(),
  }
}

function tryParseMonitorRow(cells: string[]): TzFormState['monitors']['items'][0] | null {
  if (cells.length < 8) return null
  const monitorNumber = parseLeadingNumber(cells[0] ?? '')
  const type = (cells[1] ?? '').trim().toUpperCase()
  if (!monitorNumber || !type) return null
  return {
    monitorNumber,
    type,
    pollIntervalSeconds: parseNumericOrEmpty(cells[2] ?? ''),
    markInactiveAfterSeconds: parseNumericOrEmpty(cells[3] ?? ''),
    markActiveAfterSeconds: parseNumericOrEmpty(cells[4] ?? ''),
    request: (cells[5] ?? '').trim(),
    positiveResponseNote: (cells[6] ?? '').trim(),
    monitorPort: parseNumericOrEmpty(cells[8] ?? cells[7] ?? ''),
    okResponse: (cells[6] ?? '').trim(),
    immediateDisableResponse: (cells[7] ?? '').trim(),
  }
}

function parseRoutingRulesRows(rows: string[][]): Array<Record<string, string | number>> {
  const out: Array<Record<string, string | number>> = []
  for (const cells of rows) {
    if (cells.length < 4) continue
    const ruleNumber = parseLeadingNumber(cells[0] ?? '')
    if (!ruleNumber) continue
    out.push({
      ruleNumber,
      poolNumber: parseLeadingNumber(cells[1] ?? '') ?? '',
      condition: (cells[2] ?? '').trim(),
      value: (cells[3] ?? '').trim(),
    })
  }
  return out
}

function parseTrafficModificationRulesRows(rows: string[][]): Array<Record<string, string | number>> {
  const out: Array<Record<string, string | number>> = []
  for (const cells of rows) {
    if (cells.length < 3) continue
    const ruleNumber = parseLeadingNumber(cells[0] ?? '')
    if (!ruleNumber) continue
    out.push({
      ruleNumber,
      condition: (cells[1] ?? '').trim(),
      modification: cells.slice(2).join(' ').trim(),
    })
  }
  return out
}

function applyPersistenceFromWordRow(
  cells: string[],
  form: TzFormState,
): void {
  const rowText = cells.join(' ')
  if (!/persistence/i.test(rowText)) return

  const cookieChecked = /\(\s*[xхv]\s*\)\s*persistence\s*\(cookie\)/i.test(rowText)
  const ipChecked = /\(\s*[xхv]\s*\)\s*persistence\s*\(ip\s*address\)/i.test(rowText)
  const encryptCookieChecked = /\(\s*[xхv]\s*\)\s*шифровать cookie/i.test(rowText)

  if (cookieChecked) {
    form.balancingOptions.persistence.cookie.enabled = true
    form.balancingOptions.persistence.ipAddress.enabled = false
    if (!form.balancingOptions.persistence.cookie.cookieName) {
      const hasDefaultSlb = /имя по умолчанию:\s*slb/i.test(rowText)
      if (hasDefaultSlb) form.balancingOptions.persistence.cookie.cookieName = 'slb'
    }
    form.balancingOptions.persistence.cookie.encryptCookie = encryptCookieChecked
  }

  if (ipChecked) {
    form.balancingOptions.persistence.ipAddress.enabled = true
    form.balancingOptions.persistence.cookie.enabled = false
    const timeoutMatch = rowText.match(/таймаут\s+(\d+)\s*сек/i)
    if (timeoutMatch?.[1]) {
      const t = Number.parseInt(timeoutMatch[1], 10)
      if (Number.isFinite(t)) form.balancingOptions.persistence.ipAddress.timeoutSeconds = t
    }
  }
}

function applyHttpOptionsFromWordRow(
  cells: string[],
  form: TzFormState,
): void {
  const rowText = cells.join(' ')
  if (!/x-forwarded-for|http опции/i.test(rowText)) return
  const xffChecked =
    /\(\s*[xхv]\s*\)\s*вставлять header\s*[“"']?x-forwarded-for[:：]?[”"']?/i.test(rowText) ||
    /\(\s*[xхv]\s*\)\s*x-forwarded-for/i.test(rowText)
  if (xffChecked) {
    form.balancingOptions.http.insertXForwardedFor = true
  }
}

function applyTcpOptionsFromWordRow(
  cells: string[],
  form: TzFormState,
): void {
  const rowText = cells.join(' ')
  if (!/мультиплексир|tcp-коннект/i.test(rowText)) return
  const multiplexChecked =
    /\(\s*[xхv]\s*\)\s*мультиплексир/i.test(rowText) ||
    /\(\s*[xхv]\s*\)\s*tcp-?коннект/i.test(rowText)
  if (multiplexChecked) {
    form.balancingOptions.tcp.multiplexConnections = true
  }
}

function applySslOptionsFromWordRow(
  cells: string[],
  form: TzFormState,
): void {
  const rowText = cells.join(' ')
  if (!/ssl опции|сертификат|проверять сертификат клиента|шифровать в сторону серверного пула/i.test(rowText)) {
    return
  }
  const isCheckedCell = (labelPattern: RegExp): boolean => {
    for (const cell of cells) {
      if (!labelPattern.test(cell)) continue
      return /\(\s*[xхv]\s*\)/i.test(cell)
    }
    return false
  }
  const sslOffloadChecked = isCheckedCell(/раскрывать ssl/i)
  const certificateFromCaChecked = isCheckedCell(/сертификат уц/i)
  const selfSignedChecked = isCheckedCell(/самоподписн/i)
  const encryptToServerPoolChecked = isCheckedCell(/шифровать в сторону серверного пула/i)
  const verifyClientCertChecked = isCheckedCell(/проверять сертификат клиента/i)
  const verifyClientCertWithCaChecked = isCheckedCell(/с помощью уц/i)

  if (sslOffloadChecked) {
    form.balancingOptions.ssl.sslOffload = true
    form.balancingOptions.ssl.decryptSsl = true
  }
  if (certificateFromCaChecked) {
    form.balancingOptions.ssl.certificateFromCa = true
  }
  if (selfSignedChecked) {
    form.balancingOptions.ssl.selfSignedCertificate = true
  }
  if (encryptToServerPoolChecked) {
    form.balancingOptions.ssl.encryptToServerPool = true
  }
  if (verifyClientCertChecked) {
    form.balancingOptions.ssl.verifyClientCertificate = true
  }
  if (verifyClientCertWithCaChecked) {
    form.balancingOptions.ssl.verifyClientCertificateWithCa = true
  }
}

function normalizeSslNotesLineBreaks(note: string): string {
  if (!note) return note
  let out = note
  // Known concatenations from Word table export.
  out = out.replace(/\s*(Максимальный размер заголовка)/i, '\n$1')
  out = out.replace(/\s*(Priority Group Activation)/i, '\n$1')
  out = out.replace(/\n{2,}/g, '\n')
  return out.trim()
}

function applyKeyValueToForm(
  kv: Record<string, string>,
  form: TzFormState,
  warnings: string[],
): void {
  for (const [rawK, v] of Object.entries(kv)) {
    const k = norm(rawK)
    if (!v) continue
    if (!k) continue
    if (k.includes('рис') && k.includes('код')) form.meta.risCode = v
    else if (k.includes('версия шаблона')) form.templateVersion = v.split(/\s+/)[0] ?? v
    else if (k.includes('версия') && k.includes('тз')) {
      const tzVersion = v.split(/\s+/)[0]
      if (tzVersion) form.meta.tzVersion = tzVersion
      const dateMatch = v.match(/дата\s+(\d{4}-\d{2}-\d{2})/i)
      if (dateMatch?.[1]) form.meta.tzDate = dateMatch[1]
      const authorMatch = v.match(/составитель\s+(.+)$/i)
      if (authorMatch?.[1]) form.meta.author = authorMatch[1].trim()
    } else if (k === 'епа') {
      form.meta.systemName = rawK.trim()
      const risFromEpa = parseLeadingNumber(v)
      if (risFromEpa != null) {
        form.meta.risCode = String(risFromEpa)
      }
      form.metaExtra = { ...form.metaExtra, epa: v }
    }
    else if (k.includes('дата') && k.includes('тз')) form.meta.tzDate = v
    else if (k.includes('составитель') || k.includes('автор')) form.meta.author = v
    else if (k.includes('назначение') || k.includes('контур'))
      form.meta.contourPurpose = v
    else if (k.includes('систем') || k.includes('наименование')) {
      form.meta.systemName = v
    }
    else if (k.includes('корпоративная сеть') && k.includes('интернет')) {
      const zone = parseSecurityZoneFromKey(rawK)
      if (zone) {
        form.environment.clientPlacementZone = zone
        const zoneName = v.trim()
        if (zoneName) {
          form.environment.balancerSecurityZone = zoneName
        }
      }
      else warnings.push(`Несопоставленный ключ таблицы: «${rawK}»`)
    }
    else if (k.includes('размещение') && k.includes('клиент')) {
      // In this template line value is often a helper caption, not actual placement enum.
      const looksLikeCaption = /зона безопасности балансировщика|паспорта зон безопасности/i.test(v)
      if (!looksLikeCaption) {
        form.environment.clientPlacementZone = v
      }
    }
    else if (k.includes('владелец')) {
      const parsed = parseEmailAndName(v)
      if (parsed) {
        form.environment.owners.primary.email = parsed.email
        form.environment.owners.primary.fullName = parsed.fullName
      } else {
        form.environment.owners.primary.fullName = v
      }
    } else if (k.includes('замещающ') && k.includes('владел')) {
      const parsed = parseEmailAndName(v)
      if (parsed) {
        form.environment.owners.deputy.email = parsed.email
        form.environment.owners.deputy.fullName = parsed.fullName
      } else {
        form.environment.owners.deputy.fullName = v
      }
    } else if (k.includes('максимальное количество tcp-соединений')) {
      const n = parseLeadingNumber(v)
      form.environment.maxTcpConnectionsPerSecond = n ?? ''
    }
    else if (k.includes('квот') && k.includes('проект')) {
      form.meta.funding.type = 'project_quota'
      form.meta.funding.projectQuotaNumber = v
    }
    else if (k.includes('квот') && k.includes('ис')) {
      form.meta.funding.type = 'is_quota'
      form.meta.funding.isQuotaNumber = v
    }
    else if (k.includes('подразделен')) form.environment.department = v
    else if (k.includes('email') && k.includes('ответствен'))
      form.environment.owners.primary.email = v
    else if (k.includes('фио') && k.includes('ответствен'))
      form.environment.owners.primary.fullName = v
    else {
      warnings.push(`Несопоставленный ключ таблицы: «${rawK}»`)
    }
  }
}

function tryParseVirtualServerRow(cells: string[]): TzFormState['virtualServers'][0] | null {
  if (cells.length < 3) {
    return null
  }
  const ips = cells.filter((c) => RX_IPV4.test(c.trim()))
  if (ips.length < 1) {
    return null
  }
  const vip = ips[0]
  const fqdnCell = cells.find(
    (c) => c.includes('.') && !RX_IPV4.test(c.trim()) && !c.includes('/'),
  )
  const normalizedCells = cells.map((c) => norm(c))
  const hasActive = normalizedCells.some((c) => c === 'active' || c === 'активен')
  const hasInactive = normalizedCells.some((c) => c === 'inactive' || c === 'неактивен')
  const mappedGslbWire = hasActive ? 'active' : hasInactive ? 'inactive' : ''
  return {
    dataCenter: cells[0] || '',
    balancerFqdn: fqdnCell ?? '',
    vip,
    snatToServers: ips[1] ?? '',
    balancerPort: 443,
    gslbWire: mappedGslbWire,
    poolNumber: 1,
    protocol: 'TCP',
  }
}

/**
 * Извлекает HTML и текст, заполняет форму по таблицам и фрагментам Word.
 */
export async function parseDocxToMapContent(
  file: File,
  mapMeta: { risCode: string; fqdn: string; port: number },
): Promise<WordImportResult> {
  const mammoth = await import('mammoth')
  const buf = await file.arrayBuffer()
  const [{ value: html }, { value: text }] = await Promise.all([
    mammoth.convertToHtml({ arrayBuffer: buf }),
    mammoth.extractRawText({ arrayBuffer: buf }),
  ])

  const warnings: string[] = []
  const unmapped: string[] = []

  const form = defaultTzFormState()
  form.meta.risCode = mapMeta.risCode
  form.meta.fqdn = mapMeta.fqdn
  form.meta.port = mapMeta.port

  const doc = new DOMParser().parseFromString(html, 'text/html')
  const tables = doc.querySelectorAll('table')

  tables.forEach((table, ti) => {
    const rows = tableToRows(table)
    if (rows.length === 0) return
    const tableKind: TableKind = detectTableKind(rows)
    const kv: Record<string, string> = {}
    if (tableKind === 'kv') {
      for (const cells of rows) {
        if (cells.length >= 2 && cells[0].length < 80 && !RX_IPV4.test(cells[1])) {
          kv[cells[0]] = cells.slice(1).join(' ')
        }
      }
    }
    if (tableKind === 'virtual_servers') {
      let captureSslNotes = false
      for (const cells of rows) {
        const rowText = cells.join(' ').trim()
        if (/^дополнительная информация:?$/i.test(rowText)) {
          captureSslNotes = true
          continue
        }
        if (captureSslNotes) {
          const isMeaningfulSslNote =
            rowText.length > 0 &&
            !RX_IPV4.test(rowText) &&
            !/^параметры балансировки/i.test(rowText) &&
            !/^пулы балансировки/i.test(rowText)
          if (isMeaningfulSslNote) {
            form.balancingOptions.balancerToServerSslNotes = rowText
            captureSslNotes = false
            continue
          }
        }
        applyPersistenceFromWordRow(cells, form)
        applyHttpOptionsFromWordRow(cells, form)
        applyTcpOptionsFromWordRow(cells, form)
        applySslOptionsFromWordRow(cells, form)
        const vs = tryParseVirtualServerRow(cells)
        if (vs) {
          form.virtualServers.push(vs)
        }
      }
    } else if (tableKind === 'pools') {
      for (const cells of rows) {
        const m = tryParsePoolMemberRow(cells)
        if (m) form.pools.members.push(m)
      }
    } else if (tableKind === 'monitors') {
      for (const cells of rows) {
        const mon = tryParseMonitorRow(cells)
        if (mon) form.monitors.items.push(mon)
      }
    } else if (tableKind === 'routing_rules') {
      const rules = parseRoutingRulesRows(rows)
      form.routingRulesJson = JSON.stringify(rules)
    } else if (tableKind === 'traffic_modification_rules') {
      const rules = parseTrafficModificationRulesRows(rows)
      form.trafficModificationRulesJson = JSON.stringify(rules)
    } else if (tableKind === 'kv' && Object.keys(kv).length > 0) {
      applyKeyValueToForm(kv, form, warnings)
    } else {
      unmapped.push(`Таблица ${ti + 1}: пропущена как служебная (${rows[0]?.[0] ?? ''})`)
    }
  })

  const gslbLine =
    text
      .split(/\r?\n/)
      .find((l) => /GSLB/i.test(l) && /VIP/i.test(l)) ?? ''
  if (gslbLine) {
    const g = parseGslbMarksFromWordTemplateSegment(gslbLine)
    form.balancingOptions.gslb.enabled = g.applyTo !== 'none'
    form.balancingOptions.gslb.applyTo = g.applyTo
  }

  form.metaExtra = {
    ...form.metaExtra,
    wordImportFileName: file.name,
    wordImportPreviewChars: text.length,
  }
  if (form.balancingOptions.balancerToServerSslNotes) {
    const before = form.balancingOptions.balancerToServerSslNotes
    const after = normalizeSslNotesLineBreaks(before)
    form.balancingOptions.balancerToServerSslNotes = after
  }

  if (!form.virtualServers.length) {
    warnings.push(
      'Не удалось автоматически разобрать таблицу VIP — заполните вкладку «Виртуальные серверы» вручную.',
    )
  }

  const import_report = {
    source: 'word',
    fileName: file.name,
    charCount: text.length,
    tablesFound: tables.length,
    warnings,
    unmapped_sample: unmapped.slice(0, 20),
    parser: 'html_tables_v2',
  }

  return { form, import_report }
}

/** Сериализует форму импорта в JSON для API (идентично сохранению из редактора). */
export function tzFormToApiPayload(form: TzFormState): Record<string, unknown> {
  return formStateToApiPayload(form)
}
