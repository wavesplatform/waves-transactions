import { publicKey, base58Decode, base58Encode, base64Decode, base64Encode } from '@waves/ts-lib-crypto'
import {ExchangeTransactionOrder} from '@waves/ts-types'

import {
  WithProofs,
  IBasicParams,
  WithSender
} from './transactions'
import { TPrivateKey, TSeedTypes } from './types'

export const mapObj = <T, U, K extends string>(obj: Record<K, T>, f: (v: T) => U): Record<K, U> =>
  Object.entries<T>(obj).map(([k, v]) => [k, f(v)] as [string, U])
    .reduce((acc, [k, v]) => ({ ...acc as any, [k]: v }), {} as Record<K, U>)

export function getSenderPublicKey(seedsAndIndexes: [string | TPrivateKey, number?][], params: Partial<WithSender>): string {
  if (seedsAndIndexes.length === 0 && params.senderPublicKey == null)
    throw new Error('Please provide either seed or senderPublicKey')
  else {
    return params.senderPublicKey == null ? publicKey(seedsAndIndexes[0][0]) : params.senderPublicKey
  }
}

export const base64Prefix = (str: string | null): string | null => str == null || str.startsWith('base64:') ? str : 'base64:' + str

export function decodeProof(proof: string): Uint8Array {
  return proof.startsWith('base64:') ? base64Decode(proof.slice(7)) : base58Decode(proof)
}

export function encodeProof(proof: Uint8Array): string {
  // Keep the Base58 representation for proofs within the original 64-byte limit.
  return proof.length <= 64 ? base58Encode(proof) : 'base64:' + base64Encode(proof)
}

export function addProof(tx: WithProofs, proof: string, index?: number): WithProofs {
  if (index == null) {
    tx.proofs = [...tx.proofs, proof]

    return tx
  }
  if (tx.proofs != null && !!tx.proofs[index])
    throw new Error(`Proof at index ${index} already exists.`)
  for (let i = tx.proofs.length; i < index; i++)
    tx.proofs.push('')
  tx.proofs[index] = proof

  return tx
}

export function convertToPairs(seedObj?: TSeedTypes): [string | TPrivateKey, number | undefined][] {
  //Due to typescript duck typing, 'string' type satisfies IIndexSeedMap interface. Because of this we should typecheck against string first
  if (seedObj == null) {
    return []
  } else if (typeof seedObj === 'string') {
    return [[seedObj, undefined]]
  } else if ('privateKey' in seedObj) {
    return [[seedObj, undefined]]
  } else if (Array.isArray(seedObj)) {
    return seedObj.map((s, i) => [s, i] as [string, number]).filter(([s, _]) => s)
  } else {
    const keys = Object.keys(seedObj).map(k => parseInt(k)).filter(k => !isNaN(k)).sort()

    return keys.map(k => [seedObj[k], k] as [string, number])
  }
}

export const isOrder = (p: any): p is ExchangeTransactionOrder & WithProofs & WithSender => (<ExchangeTransactionOrder & WithProofs & WithSender>p).assetPair !== undefined


export function networkByte(p: number | string | undefined, def: number): number {
  switch (typeof p) {
    case 'string':
      return p.charCodeAt(0)
    case 'number':
      return p
    default:
      return def
  }
}

export function fee(params: IBasicParams, def: number): string | number {
  if (params.fee != null) return params.fee
  if (!params.additionalFee) return def

  return def + params.additionalFee
}

export function normalizeAssetId(assetId: string | null): string | null {
  assetId = assetId || null

  return assetId === 'WAVES' ? null : assetId
}

export function chainIdFromRecipient(recipient: string): number{
  if (recipient.startsWith('alias')){
    return recipient.charCodeAt(6)
  }else {
    try {
      return base58Decode(recipient)[1]
    } catch (e) {
      throw new Error(`Invalid recipient: ${recipient}`, { cause: e })
    }
  }
}
