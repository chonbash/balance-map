import type { components } from './generated/schema'

export type MeResponse = components['schemas']['MeResponse']
export type MeUser = NonNullable<MeResponse['user']>
export type BalancingMapSummary = components['schemas']['BalancingMapSummary']
export type BalancingMapCreate = components['schemas']['BalancingMapCreate']
