/**
 * Маппинг контента версии карты (JSON API) ↔ форма ТЗ (`schema.js` / `tzSchema.ts`).
 */

import {
  type FundingType,
  type MonitorTzRow,
  type PoolMemberTzRow,
  type TzFormState,
  type VirtualServerTzRow,
  defaultTzFormState,
} from '../../../lib/tzSchema'

function num(v: unknown): number | '' {
  if (v === null || v === undefined || v === '') return ''
  const n = Number(v)
  return Number.isFinite(n) ? n : ''
}

function str(v: unknown): string {
  return v == null ? '' : String(v)
}

function readFundingType(v: unknown): FundingType {
  return v === 'is_quota' || v === 'project_quota' ? v : 'project_quota'
}

/** Из произвольного сохранённого JSON в форму ТЗ (с подстановкой default). */
export function contentToFormState(raw: unknown): TzFormState {
  const d = defaultTzFormState()
  const c =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {}

  const metaFull = (c.meta && typeof c.meta === 'object'
    ? (c.meta as Record<string, unknown>)
    : {}) as Record<string, unknown>
  const metaExtra = { ...metaFull }
  delete metaExtra.risCode
  delete metaExtra.fqdn
  delete metaExtra.port
  delete metaExtra.tzVersion
  delete metaExtra.tzDate
  delete metaExtra.author
  delete metaExtra.contourPurpose
  delete metaExtra.systemName
  delete metaExtra.funding
  delete metaExtra.templateVersion

  const funding = (metaFull.funding && typeof metaFull.funding === 'object'
    ? (metaFull.funding as Record<string, unknown>)
    : {}) as Record<string, unknown>

  const envRaw =
    c.environment && typeof c.environment === 'object' && !Array.isArray(c.environment)
      ? (c.environment as Record<string, unknown>)
      : {}
  const ownersRaw =
    envRaw.owners && typeof envRaw.owners === 'object'
      ? (envRaw.owners as Record<string, unknown>)
      : {}
  const prim =
    ownersRaw.primary && typeof ownersRaw.primary === 'object'
      ? (ownersRaw.primary as Record<string, unknown>)
      : {}
  const dep =
    ownersRaw.deputy && typeof ownersRaw.deputy === 'object'
      ? (ownersRaw.deputy as Record<string, unknown>)
      : {}

  const balRaw =
    c.balancingOptions && typeof c.balancingOptions === 'object' && !Array.isArray(c.balancingOptions)
      ? (c.balancingOptions as Record<string, unknown>)
      : {}
  const gslbRaw =
    balRaw.gslb && typeof balRaw.gslb === 'object' ? (balRaw.gslb as Record<string, unknown>) : {}
  const persRaw =
    balRaw.persistence && typeof balRaw.persistence === 'object'
      ? (balRaw.persistence as Record<string, unknown>)
      : {}
  const ipPers =
    persRaw.ipAddress && typeof persRaw.ipAddress === 'object'
      ? (persRaw.ipAddress as Record<string, unknown>)
      : {}
  const cookPers =
    persRaw.cookie && typeof persRaw.cookie === 'object'
      ? (persRaw.cookie as Record<string, unknown>)
      : {}
  const httpRaw =
    balRaw.http && typeof balRaw.http === 'object' ? (balRaw.http as Record<string, unknown>) : {}
  const tcpRaw =
    balRaw.tcp && typeof balRaw.tcp === 'object' ? (balRaw.tcp as Record<string, unknown>) : {}
  const sslRaw =
    balRaw.ssl && typeof balRaw.ssl === 'object' ? (balRaw.ssl as Record<string, unknown>) : {}
  const sslFilesRaw =
    sslRaw.certificateFiles && typeof sslRaw.certificateFiles === 'object'
      ? (sslRaw.certificateFiles as Record<string, unknown>)
      : {}

  const vsArr = Array.isArray(c.virtualServers) ? c.virtualServers : []
  const virtualServers: VirtualServerTzRow[] = vsArr.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return emptyVsRow()
    }
    const o = item as Record<string, unknown>
    if (o.dataCenter != null || o.snatToServers != null) {
      return {
        dataCenter: str(o.dataCenter),
        balancerFqdn: str(o.balancerFqdn),
        vip: str(o.vip),
        snatToServers: str(o.snatToServers),
        balancerPort: num(o.balancerPort),
        gslbWire: str(o.gslbWire),
        poolNumber: num(o.poolNumber),
        protocol: str(o.protocol),
      }
    }
    return {
      dataCenter: '',
      balancerFqdn: str(o.balancerFqdn),
      vip: str(o.vip),
      snatToServers: '',
      balancerPort: num(o.balancerPort),
      gslbWire: '',
      poolNumber: num(o.poolNumber),
      protocol: str(o.protocol) || 'TCP',
    }
  })

  const pools = c.pools && typeof c.pools === 'object' && !Array.isArray(c.pools)
    ? (c.pools as Record<string, unknown>)
    : {}
  const members = Array.isArray(pools.members) ? pools.members : []
  const poolMembers: PoolMemberTzRow[] = members.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return emptyPoolRow()
    }
    const o = item as Record<string, unknown>
    if (o.serverFqdn != null || o.serverIp != null) {
      return {
        poolNumber: num(o.poolNumber),
        serverFqdn: str(o.serverFqdn),
        serverIp: str(o.serverIp),
        serverPort: num(o.serverPort),
        monitorNumber: num(o.monitorNumber),
        dataCenter: str(o.dataCenter),
        additionalMonitorNumbers: str(o.additionalMonitorNumbers),
        serverPriority: num(o.serverPriority),
        loadBalancingMethod: str(o.loadBalancingMethod),
      }
    }
    return {
      poolNumber: num(o.poolNumber),
      serverFqdn: str(o.name ?? o.serverFqdn),
      serverIp: str(o.address ?? o.serverIp ?? o.ip),
      serverPort: num(o.serverPort ?? o.port),
      monitorNumber: num(o.monitorNumber),
      dataCenter: str(o.dataCenter),
      additionalMonitorNumbers: '',
      serverPriority: num(o.serverPriority),
      loadBalancingMethod: str(o.loadBalancingMethod) || 'ROUND-ROBIN',
    }
  })

  const mon = c.monitors && typeof c.monitors === 'object' && !Array.isArray(c.monitors)
    ? (c.monitors as Record<string, unknown>)
    : {}
  const mitems = Array.isArray(mon.items) ? mon.items : []
  const monitorItems: MonitorTzRow[] = mitems.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return emptyMonitorRow()
    }
    const o = item as Record<string, unknown>
    if (o.monitorNumber != null || o.pollIntervalSeconds != null) {
      return {
        monitorNumber: num(o.monitorNumber),
        type: str(o.type),
        pollIntervalSeconds: num(o.pollIntervalSeconds),
        markInactiveAfterSeconds: num(o.markInactiveAfterSeconds),
        markActiveAfterSeconds: num(o.markActiveAfterSeconds),
        request: str(o.request),
        positiveResponseNote: str(o.positiveResponseNote),
        monitorPort: num(o.monitorPort),
        okResponse: str(o.okResponse),
        immediateDisableResponse: str(o.immediateDisableResponse),
      }
    }
    return {
      monitorNumber: num(o.monitorNumber ?? o.name),
      type: str(o.type ?? o.monitorType ?? 'HTTPS'),
      pollIntervalSeconds: num(o.pollIntervalSeconds ?? o.interval),
      markInactiveAfterSeconds: '',
      markActiveAfterSeconds: '',
      request: str(o.request),
      positiveResponseNote: str(o.positiveResponseNote ?? '200'),
      monitorPort: num(o.monitorPort),
      okResponse: str(o.okResponse ?? '200'),
      immediateDisableResponse: str(o.immediateDisableResponse ?? ''),
    }
  })

  return {
    documentType: str(c.documentType) || d.documentType,
    schemaVersion: str(c.schemaVersion) || d.schemaVersion,
    templateVersion: str(c.templateVersion ?? metaFull.templateVersion) || d.templateVersion,
    meta: {
      risCode: str(metaFull.risCode),
      fqdn: str(metaFull.fqdn),
      port: num(metaFull.port),
      tzVersion: str(metaFull.tzVersion) || d.meta.tzVersion,
      tzDate: str(metaFull.tzDate),
      author: str(metaFull.author),
      contourPurpose: str(metaFull.contourPurpose),
      systemName: str(metaFull.systemName),
      funding: {
        type: readFundingType(funding.type),
        projectQuotaNumber: str(funding.projectQuotaNumber),
        isQuotaNumber: str(funding.isQuotaNumber),
      },
    },
    metaExtra,
    environment: {
      balancerSecurityZone: str(envRaw.balancerSecurityZone),
      securityZonesReferenceUrl:
        str(envRaw.securityZonesReferenceUrl) || d.environment.securityZonesReferenceUrl,
      clientPlacementZone: str(envRaw.clientPlacementZone),
      owners: {
        primary: {
          email: str(prim.email),
          fullName: str(prim.fullName),
        },
        deputy: {
          email: str(dep.email),
          fullName: str(dep.fullName),
        },
      },
      department: str(envRaw.department),
      maxTcpConnectionsPerSecond: num(envRaw.maxTcpConnectionsPerSecond),
    },
    virtualServers: virtualServers.length ? virtualServers : [],
    balancingOptions: {
      gslb: {
        enabled: Boolean(gslbRaw.enabled),
        applyTo:
          gslbRaw.applyTo === 'vip' || gslbRaw.applyTo === 'servers' || gslbRaw.applyTo === 'none'
            ? gslbRaw.applyTo
            : 'none',
        dnsDelegationType: str(gslbRaw.dnsDelegationType),
        dnsTtlSeconds: num(gslbRaw.dnsTtlSeconds),
      },
      persistence: {
        ipAddress: {
          enabled: Boolean(ipPers.enabled),
          timeoutSeconds: num(ipPers.timeoutSeconds),
        },
        cookie: {
          enabled: Boolean(cookPers.enabled),
          cookieName: str(cookPers.cookieName),
          encryptCookie: Boolean(cookPers.encryptCookie),
        },
      },
      http: {
        insertXForwardedFor: Boolean(httpRaw.insertXForwardedFor),
        failbackUrl: str(httpRaw.failbackUrl),
      },
      tcp: {
        multiplexConnections: Boolean(tcpRaw.multiplexConnections),
      },
      ssl: {
        sslOffload: Boolean(sslRaw.sslOffload),
        decryptSsl: Boolean(sslRaw.decryptSsl),
        certificateFromCa: Boolean(sslRaw.certificateFromCa),
        selfSignedCertificate: Boolean(sslRaw.selfSignedCertificate),
        encryptToServerPool: Boolean(sslRaw.encryptToServerPool),
        verifyClientCertificate: Boolean(sslRaw.verifyClientCertificate),
        verifyClientCertificateWithCa: Boolean(sslRaw.verifyClientCertificateWithCa),
        certificateFiles: {
          trust: str(sslFilesRaw.trust),
          cert: str(sslFilesRaw.cert),
          key: str(sslFilesRaw.key),
        },
      },
      balancerToServerSslNotes: str(balRaw.balancerToServerSslNotes),
    },
    pools: { members: poolMembers },
    monitors: { items: monitorItems },
    routingRulesJson: Array.isArray(c.routingRules)
      ? JSON.stringify(c.routingRules, null, 2)
      : '[]',
    trafficModificationRulesJson: Array.isArray(c.trafficModificationRules)
      ? JSON.stringify(c.trafficModificationRules, null, 2)
      : '[]',
    additionalNotes: str(c.additionalNotes),
  }
}

export function emptyVsRow(): VirtualServerTzRow {
  return {
    dataCenter: '',
    balancerFqdn: '',
    vip: '',
    snatToServers: '',
    balancerPort: '',
    gslbWire: '',
    poolNumber: '',
    protocol: 'TCP',
  }
}

export function emptyPoolRow(): PoolMemberTzRow {
  return {
    poolNumber: '',
    serverFqdn: '',
    serverIp: '',
    serverPort: '',
    monitorNumber: '',
    dataCenter: '',
    additionalMonitorNumbers: '',
    serverPriority: '',
    loadBalancingMethod: 'ROUND-ROBIN',
  }
}

export function emptyMonitorRow(): MonitorTzRow {
  return {
    monitorNumber: '',
    type: 'HTTPS',
    pollIntervalSeconds: '',
    markInactiveAfterSeconds: '',
    markActiveAfterSeconds: '',
    request: '',
    positiveResponseNote: '',
    monitorPort: '',
    okResponse: '',
    immediateDisableResponse: '',
  }
}

export function formStateToApiPayload(s: TzFormState): Record<string, unknown> {
  const meta: Record<string, unknown> = { ...(s.metaExtra as Record<string, unknown>) }
  meta.risCode = s.meta.risCode.trim()
  meta.fqdn = s.meta.fqdn.trim()
  meta.port = s.meta.port === '' ? null : Number(s.meta.port)
  meta.tzVersion = s.meta.tzVersion.trim()
  meta.tzDate = s.meta.tzDate.trim()
  meta.author = s.meta.author.trim()
  meta.contourPurpose = s.meta.contourPurpose.trim()
  meta.systemName = s.meta.systemName.trim()
  meta.funding = {
    type: s.meta.funding.type,
    projectQuotaNumber: s.meta.funding.projectQuotaNumber.trim(),
    isQuotaNumber: s.meta.funding.isQuotaNumber.trim(),
  }
  meta.templateVersion = s.templateVersion.trim()

  const virtualServers = s.virtualServers.map((vs) => ({
    dataCenter: vs.dataCenter.trim(),
    balancerFqdn: vs.balancerFqdn.trim(),
    vip: vs.vip.trim(),
    snatToServers: vs.snatToServers.trim(),
    balancerPort: vs.balancerPort === '' ? null : Number(vs.balancerPort),
    gslbWire: vs.gslbWire.trim(),
    poolNumber: vs.poolNumber === '' ? null : Number(vs.poolNumber),
    protocol: vs.protocol.trim(),
  }))

  const poolMembers = s.pools.members.map((m) => ({
    poolNumber: m.poolNumber === '' ? null : Number(m.poolNumber),
    serverFqdn: m.serverFqdn.trim(),
    serverIp: m.serverIp.trim(),
    serverPort: m.serverPort === '' ? null : Number(m.serverPort),
    monitorNumber: m.monitorNumber === '' ? null : Number(m.monitorNumber),
    dataCenter: m.dataCenter.trim(),
    additionalMonitorNumbers: m.additionalMonitorNumbers.trim(),
    serverPriority: m.serverPriority === '' ? null : Number(m.serverPriority),
    loadBalancingMethod: m.loadBalancingMethod.trim(),
  }))

  let routingRules: unknown[] = []
  try {
    const p = JSON.parse(s.routingRulesJson || '[]') as unknown
    routingRules = Array.isArray(p) ? p : []
  } catch {
    routingRules = []
  }
  let trafficModificationRules: unknown[] = []
  try {
    const p = JSON.parse(s.trafficModificationRulesJson || '[]') as unknown
    trafficModificationRules = Array.isArray(p) ? p : []
  } catch {
    trafficModificationRules = []
  }

  const monitorItems = s.monitors.items.map((mon) => ({
    monitorNumber: mon.monitorNumber === '' ? null : Number(mon.monitorNumber),
    type: mon.type.trim(),
    pollIntervalSeconds:
      mon.pollIntervalSeconds === '' ? null : Number(mon.pollIntervalSeconds),
    markInactiveAfterSeconds:
      mon.markInactiveAfterSeconds === '' ? null : Number(mon.markInactiveAfterSeconds),
    markActiveAfterSeconds:
      mon.markActiveAfterSeconds === '' ? null : Number(mon.markActiveAfterSeconds),
    request: mon.request,
    positiveResponseNote: mon.positiveResponseNote.trim(),
    monitorPort: mon.monitorPort === '' ? null : Number(mon.monitorPort),
    okResponse: mon.okResponse.trim(),
    immediateDisableResponse: mon.immediateDisableResponse.trim(),
  }))

  return {
    documentType: s.documentType.trim() || 'f5_balancing_tz',
    schemaVersion: s.schemaVersion.trim() || '1.0',
    templateVersion: s.templateVersion.trim(),
    meta,
    environment: {
      balancerSecurityZone: s.environment.balancerSecurityZone.trim(),
      securityZonesReferenceUrl: s.environment.securityZonesReferenceUrl.trim(),
      clientPlacementZone: s.environment.clientPlacementZone.trim(),
      owners: {
        primary: {
          email: s.environment.owners.primary.email.trim(),
          fullName: s.environment.owners.primary.fullName.trim(),
        },
        deputy: {
          email: s.environment.owners.deputy.email.trim(),
          fullName: s.environment.owners.deputy.fullName.trim(),
        },
      },
      department: s.environment.department.trim(),
      maxTcpConnectionsPerSecond:
        s.environment.maxTcpConnectionsPerSecond === ''
          ? null
          : Number(s.environment.maxTcpConnectionsPerSecond),
    },
    virtualServers,
    balancingOptions: {
      gslb: {
        enabled: s.balancingOptions.gslb.enabled,
        applyTo: s.balancingOptions.gslb.applyTo,
        dnsDelegationType: s.balancingOptions.gslb.dnsDelegationType.trim(),
        dnsTtlSeconds:
          s.balancingOptions.gslb.dnsTtlSeconds === ''
            ? null
            : Number(s.balancingOptions.gslb.dnsTtlSeconds),
      },
      persistence: {
        ipAddress: {
          enabled: s.balancingOptions.persistence.ipAddress.enabled,
          timeoutSeconds:
            s.balancingOptions.persistence.ipAddress.timeoutSeconds === ''
              ? null
              : Number(s.balancingOptions.persistence.ipAddress.timeoutSeconds),
        },
        cookie: {
          enabled: s.balancingOptions.persistence.cookie.enabled,
          cookieName: s.balancingOptions.persistence.cookie.cookieName.trim(),
          encryptCookie: s.balancingOptions.persistence.cookie.encryptCookie,
        },
      },
      http: {
        insertXForwardedFor: s.balancingOptions.http.insertXForwardedFor,
        failbackUrl: s.balancingOptions.http.failbackUrl.trim(),
      },
      tcp: {
        multiplexConnections: s.balancingOptions.tcp.multiplexConnections,
      },
      ssl: { ...s.balancingOptions.ssl },
      balancerToServerSslNotes: s.balancingOptions.balancerToServerSslNotes.trim(),
    },
    pools: { members: poolMembers },
    monitors: { items: monitorItems },
    routingRules,
    trafficModificationRules,
    additionalNotes: s.additionalNotes.trim(),
  }
}

export type { TzFormState }
export { defaultTzFormState } from '../../../lib/tzSchema'
