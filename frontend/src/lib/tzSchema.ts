/**
 * Доменная схема ТЗ F5 (шаблон 3.3) — порт логики из корневого `schema.js`.
 * Используется для значений по умолчанию, валидации и очистки пустых полей.
 */

export const FUNDING_TYPES = {
  is_quota: 'Квота ИС',
  project_quota: 'Квота Проекта',
} as const

export type FundingType = keyof typeof FUNDING_TYPES

export const SECURITY_ZONES = {
  corporate_network: 'Корпоративная сеть',
  internet: 'Интернет',
  corporate_and_internet: 'Корпоративная сеть + Интернет',
} as const

export type SecurityZone = keyof typeof SECURITY_ZONES

export const MONITOR_TYPES = ['HTTP', 'HTTPS', 'TCP'] as const
export type MonitorType = (typeof MONITOR_TYPES)[number]

export type VirtualServerTzRow = {
  dataCenter: string
  balancerFqdn: string
  vip: string
  snatToServers: string
  balancerPort: number | ''
  gslbWire: string
  poolNumber: number | ''
  protocol: string
}

export type PoolMemberTzRow = {
  poolNumber: number | ''
  serverFqdn: string
  serverIp: string
  serverPort: number | ''
  monitorNumber: number | ''
  dataCenter: string
  additionalMonitorNumbers: string
  serverPriority: number | ''
  loadBalancingMethod: string
}

export type MonitorTzRow = {
  monitorNumber: number | ''
  type: string
  pollIntervalSeconds: number | ''
  markInactiveAfterSeconds: number | ''
  markActiveAfterSeconds: number | ''
  request: string
  positiveResponseNote: string
  monitorPort: number | ''
  okResponse: string
  immediateDisableResponse: string
}

export type BalancingOptionsTz = {
  gslb: {
    enabled: boolean
    applyTo: 'none' | 'vip' | 'servers'
    dnsDelegationType: string
    dnsTtlSeconds: number | ''
  }
  persistence: {
    ipAddress: { enabled: boolean; timeoutSeconds: number | '' }
    cookie: { enabled: boolean; cookieName: string; encryptCookie: boolean }
  }
  http: { insertXForwardedFor: boolean; failbackUrl: string }
  tcp: { multiplexConnections: boolean }
  ssl: {
    sslOffload: boolean
    decryptSsl: boolean
    certificateFromCa: boolean
    selfSignedCertificate: boolean
    encryptToServerPool: boolean
    verifyClientCertificate: boolean
    verifyClientCertificateWithCa: boolean
    certificateFiles: {
      trust: string
      cert: string
      key: string
    }
  }
  balancerToServerSslNotes: string
}

export type TzFormState = {
  documentType: string
  /** Совместимость с API (`map_content.py`). */
  schemaVersion: string
  /** Версия шаблона Word из `schema.js`. */
  templateVersion: string
  meta: {
    risCode: string
    fqdn: string
    port: number | ''
    tzVersion: string
    tzDate: string
    author: string
    contourPurpose: string
    systemName: string
    funding: { type: FundingType; projectQuotaNumber: string; isQuotaNumber: string }
  }
  environment: {
    balancerSecurityZone: string
    securityZonesReferenceUrl: string
    clientPlacementZone: string
    owners: {
      primary: { email: string; fullName: string }
      deputy: { email: string; fullName: string }
    }
    department: string
    maxTcpConnectionsPerSecond: number | ''
  }
  virtualServers: VirtualServerTzRow[]
  balancingOptions: BalancingOptionsTz
  pools: { members: PoolMemberTzRow[] }
  monitors: { items: MonitorTzRow[] }
  /** Редактирование как JSON-массивы (в UI — только в «Служебном режиме»). */
  routingRulesJson: string
  trafficModificationRulesJson: string
  additionalNotes: string
  /** Нестандартные поля из импорта / legacy. */
  metaExtra: Record<string, unknown>
}

export function defaultTzFormState(): TzFormState {
  return {
    documentType: 'f5_balancing_tz',
    schemaVersion: '1.0',
    templateVersion: '3.3',
    meta: {
      risCode: '',
      fqdn: '',
      port: '',
      tzVersion: '1.00',
      tzDate: '',
      author: '',
      contourPurpose: '',
      systemName: '',
      funding: { type: 'project_quota', projectQuotaNumber: '', isQuotaNumber: '' },
    },
    environment: {
      balancerSecurityZone: '',
      securityZonesReferenceUrl: '', // указать ссылку на инструкции
      clientPlacementZone: '',
      owners: {
        primary: { email: '', fullName: '' },
        deputy: { email: '', fullName: '' },
      },
      department: '',
      maxTcpConnectionsPerSecond: '',
    },
    virtualServers: [],
    balancingOptions: {
      gslb: {
        enabled: false,
        applyTo: 'none',
        dnsDelegationType: '',
        dnsTtlSeconds: '',
      },
      persistence: {
        ipAddress: { enabled: false, timeoutSeconds: '' },
        cookie: { enabled: false, cookieName: '', encryptCookie: false },
      },
      http: { insertXForwardedFor: false, failbackUrl: '' },
      tcp: { multiplexConnections: false },
      ssl: {
        sslOffload: false,
        decryptSsl: false,
        certificateFromCa: false,
        selfSignedCertificate: false,
        encryptToServerPool: false,
        verifyClientCertificate: false,
        verifyClientCertificateWithCa: false,
        certificateFiles: {
          trust: '',
          cert: '',
          key: '',
        },
      },
      balancerToServerSslNotes: '',
    },
    pools: { members: [] },
    monitors: { items: [] },
    routingRulesJson: '[]',
    trafficModificationRulesJson: '[]',
    additionalNotes: '',
    metaExtra: {},
  }
}

const RX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const RX_IPV4 =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0
}

export type TzValidationResult = { errors: string[]; warnings: string[] }

/** Валидация формы ТЗ (аналог `schema.js` validate). */
export function validateTzForm(state: TzFormState): TzValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  if (!isNonEmptyString(state.meta.tzDate))
    errors.push('Дата ТЗ: укажите дату')
  if (!isNonEmptyString(state.meta.author))
    errors.push('Составитель: укажите ФИО')
  if (!isNonEmptyString(state.meta.contourPurpose))
    errors.push('Назначение контура: заполните поле')
  if (!isNonEmptyString(state.meta.systemName))
    errors.push('Название системы: заполните поле')
  if (!isNonEmptyString(state.meta.risCode)) errors.push('Код РИС: обязательное поле')
  if (!isNonEmptyString(state.meta.fqdn))
    errors.push('FQDN сервиса: обязательное поле')
  if (state.meta.port === '' || state.meta.port === null)
    errors.push('Порт: обязательное поле')

  if (state.meta.funding.type === 'project_quota') {
    if (!isNonEmptyString(state.meta.funding.projectQuotaNumber))
      errors.push('Номер квоты проекта: обязателен при типе «Квота проекта»')
  } else if (state.meta.funding.type === 'is_quota') {
    if (!isNonEmptyString(state.meta.funding.isQuotaNumber))
      errors.push('Номер квоты ИС: обязателен при типе «Квота ИС»')
  }

  if (state.environment.maxTcpConnectionsPerSecond === '' ||
    state.environment.maxTcpConnectionsPerSecond === null) {
    warnings.push('Пиковое число TCP-соединений/сек: рекомендуется указать')
  }

  const pe = state.environment.owners.primary.email.trim()
  if (pe) {
    if (!RX_EMAIL.test(pe)) errors.push('Email ответственного: неверный формат')
  } else {
    warnings.push('Email ответственного: рекомендуется указать владельца')
  }

  const de = state.environment.owners.deputy.email.trim()
  if (de && !RX_EMAIL.test(de))
    errors.push('Email заместителя: неверный формат')

  if (!state.virtualServers.length)
    errors.push('Виртуальные серверы: добавьте хотя бы одну строку')

  state.virtualServers.forEach((vs, i) => {
    const p = `ВС #${i + 1}`
    if (!isNonEmptyString(vs.dataCenter)) errors.push(`${p}: ЦОД`)
    if (!isNonEmptyString(vs.balancerFqdn)) errors.push(`${p}: FQDN балансировщика`)
    if (!isNonEmptyString(vs.vip)) errors.push(`${p}: VIP`)
    else if (!RX_IPV4.test(vs.vip.trim()))
      warnings.push(`${p}: VIP похоже не IPv4 — проверьте`)
    if (!isNonEmptyString(vs.snatToServers)) errors.push(`${p}: SNAT к серверам`)
    if (vs.balancerPort === '' || vs.balancerPort === null)
      errors.push(`${p}: порт балансировщика`)
    if (isNonEmptyString(state.meta.fqdn) && vs.balancerFqdn !== state.meta.fqdn)
      errors.push(`${p}: FQDN должен совпадать с полем «FQDN сервиса»`)
    if (state.meta.port !== '' && vs.balancerPort !== state.meta.port)
      errors.push(`${p}: порт должен совпадать с полем «Порт»`)
    if (!isNonEmptyString(vs.protocol)) errors.push(`${p}: протокол`)
  })

  const bo = state.balancingOptions
  if (
    bo.persistence.cookie.enabled &&
    bo.persistence.cookie.encryptCookie &&
    !bo.ssl.decryptSsl
  ) {
    errors.push('SSL: включите «Раскрывать SSL», если включено шифрование cookie')
  }
  if (bo.ssl.certificateFromCa) {
    if (!isNonEmptyString(bo.ssl.certificateFiles.trust))
      warnings.push('SSL: загрузите файл Trust (x509)')
    if (!isNonEmptyString(bo.ssl.certificateFiles.cert))
      warnings.push('SSL: загрузите файл Cert (x509)')
    if (!isNonEmptyString(bo.ssl.certificateFiles.key))
      warnings.push('SSL: загрузите файл Key (x509)')
  }
  if (bo.persistence.cookie.enabled && !isNonEmptyString(bo.persistence.cookie.cookieName))
    warnings.push('Имя cookie: при включённой cookie часто задают «slb»')

  if (!state.pools.members.length)
    errors.push('Участники пулов: добавьте строки')

  state.pools.members.forEach((m, i) => {
    const p = `Пул #${i + 1}`
    if (m.poolNumber === '' || m.poolNumber === null) errors.push(`${p}: № пула`)
    if (!isNonEmptyString(m.serverFqdn)) errors.push(`${p}: FQDN сервера`)
    if (!isNonEmptyString(m.serverIp)) errors.push(`${p}: IP сервера`)
    else if (!RX_IPV4.test(m.serverIp.trim()))
      warnings.push(`${p}: IP похоже не IPv4`)
    if (m.serverPort === '' || m.serverPort === null) errors.push(`${p}: порт сервера`)
    if (m.monitorNumber === '' || m.monitorNumber === null)
      errors.push(`${p}: № монитора`)
    if (!isNonEmptyString(m.dataCenter)) errors.push(`${p}: ЦОД`)
    if (!isNonEmptyString(m.loadBalancingMethod))
      errors.push(`${p}: метод балансировки`)
  })

  if (!state.monitors.items.length)
    errors.push('Мониторы: добавьте хотя бы один монитор')

  state.monitors.items.forEach((mon, i) => {
    const p = `Монитор #${i + 1}`
    if (mon.monitorNumber === '' || mon.monitorNumber === null)
      errors.push(`${p}: номер`)
    if (!MONITOR_TYPES.includes(mon.type as MonitorType))
      errors.push(`${p}: тип — HTTP, HTTPS или TCP`)
    if (mon.pollIntervalSeconds === '' || mon.pollIntervalSeconds === null)
      warnings.push(`${p}: интервал опроса (сек)`)
    if (!isNonEmptyString(mon.request)) errors.push(`${p}: HTTP-запрос`)
    if (mon.monitorPort === '' || mon.monitorPort === null)
      errors.push(`${p}: порт монитора`)
  })

  return { errors, warnings }
}

/** Рекурсивно убирает пустые строки, null и пустые объекты/массивы. */
export function cleanEmptyDeep(value: unknown): unknown {
  if (value === null || value === undefined) return undefined
  if (typeof value === 'string') {
    const t = value.trim()
    return t === '' ? undefined : value
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value
  if (Array.isArray(value)) {
    const arr = value
      .map((x) => cleanEmptyDeep(x))
      .filter((x) => x !== undefined)
    return arr.length ? arr : undefined
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    Object.keys(value as object).forEach((k) => {
      const v = cleanEmptyDeep((value as Record<string, unknown>)[k])
      if (v !== undefined) out[k] = v
    })
    return Object.keys(out).length ? out : undefined
  }
  return value
}

export function wordParenTokenIsChecked(parenToken: string | null | undefined): boolean {
  if (parenToken == null || typeof parenToken !== 'string') return false
  const m = parenToken.match(/^\(\s*([^)]*?)\s*\)$/)
  if (!m) return false
  const inner = m[1].replace(/\s/g, '')
  if (inner === '') return false
  return /^[xXхХvV]$/.test(inner)
}

export function parseGslbMarksFromWordTemplateSegment(segment: string): {
  enabled: boolean
  applyTo: 'none' | 'vip' | 'servers'
} {
  const s = String(segment || '').trim()
  let enabled = false
  let forVip = false
  let forServers = false
  const re =
    /GSLB\s+(\([^)]*\))\s+GSLB для VIP\s+(\([^)]*\))\s+GSLB для серверов(?:\s+(\([^)]*\)))?/i
  const m = s.match(re)
  if (m) {
    enabled = wordParenTokenIsChecked(m[1])
    forVip = wordParenTokenIsChecked(m[2])
    forServers = m[3] ? wordParenTokenIsChecked(m[3]) : false
  }
  const gslbMarksToApplyTo = (a: boolean, b: boolean): 'none' | 'vip' | 'servers' => {
    if (a && b) return 'vip'
    if (a) return 'vip'
    if (b) return 'servers'
    return 'none'
  }
  return {
    enabled,
    applyTo: gslbMarksToApplyTo(forVip, forServers),
  }
}
