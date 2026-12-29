import {binary} from '@waves/marshall'
import {mlDsa44Verify, mlDsa65Verify, mlDsa87Verify, address, crypto, verifySignature} from '@waves/ts-lib-crypto'
import {
    AliasTransaction,
    BurnTransaction,
    CancelLeaseTransaction,
    CommitToGenerationTransaction,
    DataTransaction,
    ExchangeTransaction,
    ExchangeTransactionOrder,
    InvokeScriptTransaction,
    IssueTransaction,
    LeaseTransaction,
    Long,
    MassTransferTransaction,
    ReissueTransaction,
    SetAssetScriptTransaction,
    SetScriptTransaction, SignedIExchangeTransactionOrder,
    SignedTransaction,
    SponsorshipTransaction,
    Transaction,
    TRANSACTION_TYPE,
    TransferTransaction, UpdateAssetInfoTransaction,
} from '@waves/ts-types'

import {TSeedTypes} from './types'
import {txToProtoBytes} from './proto-serialize'
import {DEFAULT_VERSIONS} from './defaultVersions'
import {issue} from './transactions/issue'
import {transfer} from './transactions/transfer'
import {reissue} from './transactions/reissue'
import {burn} from './transactions/burn'
import {lease} from './transactions/lease'
import {cancelLease} from './transactions/cancel-lease'
import {data} from './transactions/data'
import {massTransfer} from './transactions/mass-transfer'
import {alias} from './transactions/alias'
import {setScript} from './transactions/set-script'
import {addProof, decodeProof, encodeProof, isOrder} from './generic'
import {setAssetScript} from './transactions/set-asset-script'
import {exchange} from './transactions/exchange'
import {sponsorship} from './transactions/sponsorship'
import {invokeScript} from './transactions/invoke-script'
import {serializeCustomData, TSignedData} from './requests/custom-data'
import {serializeAuthData} from './requests/auth'
import {serializeWavesAuthData} from './requests/wavesAuth'
import {commitToGeneration} from './transactions/commit-to-generation'
import {IAuthParams, TTransaction, TTxParams, WithProofs, WithTxType} from './transactions'
import {updateAssetInfo} from './transactions/update-asset-info'

const {mlDsa44Sign, mlDsa65Sign, mlDsa87Sign} = crypto({output: 'Bytes'})

export const txTypeMap: { [type: number]: { sign: (tx: Transaction<Long> | TTxParams & WithTxType, seed: TSeedTypes) => SignedTransaction<Transaction<Long>> } } = {
    [TRANSACTION_TYPE.ISSUE]: {sign: (x, seed) => issue(x as IssueTransaction<Long>, seed)},
    [TRANSACTION_TYPE.TRANSFER]: {sign: (x, seed) => transfer(x as TransferTransaction<Long>, seed)},
    [TRANSACTION_TYPE.REISSUE]: {sign: (x, seed) => reissue(x as ReissueTransaction<Long>, seed)},
    [TRANSACTION_TYPE.BURN]: {sign: (x, seed) => burn(x as BurnTransaction<Long>, seed)},
    [TRANSACTION_TYPE.LEASE]: {sign: (x, seed) => lease(x as LeaseTransaction<Long>, seed)},
    [TRANSACTION_TYPE.CANCEL_LEASE]: {sign: (x, seed) => cancelLease(x as CancelLeaseTransaction, seed)},
    [TRANSACTION_TYPE.ALIAS]: {sign: (x, seed) => alias(x as AliasTransaction, seed)},
    [TRANSACTION_TYPE.MASS_TRANSFER]: {sign: (x, seed) => massTransfer(x as MassTransferTransaction, seed)},
    [TRANSACTION_TYPE.DATA]: {sign: (x, seed) => data(x as DataTransaction, seed)},
    [TRANSACTION_TYPE.SET_SCRIPT]: {sign: (x, seed) => setScript(x as SetScriptTransaction, seed)},
    [TRANSACTION_TYPE.SET_ASSET_SCRIPT]: {sign: (x, seed) => setAssetScript(x as SetAssetScriptTransaction, seed)},
    [TRANSACTION_TYPE.SPONSORSHIP]: {sign: (x, seed) => sponsorship(x as SponsorshipTransaction, seed)},
    [TRANSACTION_TYPE.EXCHANGE]: {sign: (x, seed) => exchange(x as ExchangeTransaction & WithProofs, seed)},
    [TRANSACTION_TYPE.INVOKE_SCRIPT]: {sign: (x, seed) => invokeScript(x as InvokeScriptTransaction, seed)},
    [TRANSACTION_TYPE.UPDATE_ASSET_INFO]: {sign: (x, seed) => updateAssetInfo(x as UpdateAssetInfoTransaction, seed)},
    [TRANSACTION_TYPE.COMMIT_TO_GENERATION]: {sign: (x, seed) => commitToGeneration(x as CommitToGenerationTransaction, seed)},
    // [TRANSACTION_TYPE.INVOKE_EXPRESSION]: {sign: (x, seed) => invokeExpression(x as InvokeExpressionTransaction, seed)},
}

const latestVersionByType: Record<number, number> = {
    [TRANSACTION_TYPE.ISSUE]: DEFAULT_VERSIONS.ISSUE,
    [TRANSACTION_TYPE.TRANSFER]: DEFAULT_VERSIONS.TRANSFER,
    [TRANSACTION_TYPE.REISSUE]: DEFAULT_VERSIONS.REISSUE,
    [TRANSACTION_TYPE.BURN]: DEFAULT_VERSIONS.BURN,
    [TRANSACTION_TYPE.EXCHANGE]: DEFAULT_VERSIONS.EXCHANGE,
    [TRANSACTION_TYPE.LEASE]: DEFAULT_VERSIONS.LEASE,
    [TRANSACTION_TYPE.CANCEL_LEASE]: DEFAULT_VERSIONS.CANCEL_LEASE,
    [TRANSACTION_TYPE.ALIAS]: DEFAULT_VERSIONS.ALIAS,
    [TRANSACTION_TYPE.MASS_TRANSFER]: DEFAULT_VERSIONS.MASS_TRANSFER,
    [TRANSACTION_TYPE.DATA]: DEFAULT_VERSIONS.DATA,
    [TRANSACTION_TYPE.SET_SCRIPT]: DEFAULT_VERSIONS.SET_SCRIPT,
    [TRANSACTION_TYPE.SPONSORSHIP]: DEFAULT_VERSIONS.SPONSORSHIP,
    [TRANSACTION_TYPE.SET_ASSET_SCRIPT]: DEFAULT_VERSIONS.SET_ASSET_SCRIPT,
    [TRANSACTION_TYPE.INVOKE_SCRIPT]: DEFAULT_VERSIONS.INVOKE_SCRIPT,
    [TRANSACTION_TYPE.UPDATE_ASSET_INFO]: DEFAULT_VERSIONS.UPDATE_ASSET_INFO,
    [TRANSACTION_TYPE.COMMIT_TO_GENERATION]: DEFAULT_VERSIONS.COMMIT_TO_GENERATION,
}

/**
 * Signs arbitrary transaction. Can also create signed transaction if provided params have type field
 * @param tx
 * @param seed
 */
export function signTx(tx: Transaction | TTxParams & WithTxType, seed: TSeedTypes): SignedTransaction<Transaction> {
    if (!txTypeMap[tx.type]) throw new Error(`Unknown tx type: ${tx.type}`)

    return txTypeMap[tx.type].sign(tx, seed)
}

/**
 * Converts transaction or order object to Uint8Array
 * @param obj transaction or order
 */
export function serialize(obj: Transaction | SignedIExchangeTransactionOrder<ExchangeTransactionOrder>): Uint8Array {
    if (isOrder(obj)) return binary.serializeOrder(obj)

    const tx = obj as Transaction

    if (latestVersionByType[tx.type] === tx.version) return txToProtoBytes(tx as any)

    return binary.serializeTx(obj)
}

/**
 * Verifies signature of transaction or order
 * @param obj
 * @param proofN - proof index. Takes first proof by default
 * @param publicKey - takes senderPublicKey by default
 */
export function verify(obj: TTransaction & WithProofs | SignedIExchangeTransactionOrder<ExchangeTransactionOrder>, proofN = 0, publicKey?: string): boolean {
    publicKey = publicKey || obj.senderPublicKey
    const bytes = serialize(obj)
    const signature = obj.version == null ? (obj as any).signature : (obj as any).proofs[proofN]

    return verifySignature(publicKey, bytes, signature)
}

export type TMlDsaLevel = 44 | 65 | 87

/**
 * Signs the serialized transaction bytes with ML-DSA and adds a Base64 proof.
 * Appends by default. Pass proofN to write to a specific empty slot.
 */
export function mlDsaSignTx<T extends TTransaction>(
    tx: T,
    secretKey: Uint8Array,
    level: TMlDsaLevel,
    proofN?: number,
): T & WithProofs {
    const signedTx = {...tx, proofs: [...((tx as Partial<WithProofs>).proofs ?? [])]}
    const index = proofN ?? signedTx.proofs.length
    if (!Number.isInteger(index) || index < 0 || index >= 8) {
        throw new RangeError('Proof index must be an integer from 0 to 7.')
    }

    const bytes = serialize(tx)
    let signature: Uint8Array
    switch (level) {
        case 44:
            signature = mlDsa44Sign(secretKey, bytes)
            break
        case 65:
            signature = mlDsa65Sign(secretKey, bytes)
            break
        case 87:
            signature = mlDsa87Sign(secretKey, bytes)
            break
        default:
            throw new Error(`Unsupported ML-DSA level: ${level}`)
    }

    addProof(signedTx, encodeProof(signature), proofN)
    return signedTx
}

/**
 * Verifies an ML-DSA transaction or exchange order proof.
 */
export function mlDsaVerify(
    obj: TTransaction & WithProofs | SignedIExchangeTransactionOrder<ExchangeTransactionOrder>,
    publicKey: Uint8Array | number[] | string,
    level: TMlDsaLevel,
    proofN = 0,
): boolean {
    if (!Number.isInteger(proofN) || proofN < 0) return false
    const signature = obj.version == null
        ? (obj as any).signature
        : (obj as any).proofs?.[proofN]
    if (!signature) return false

    let signatureBytes: Uint8Array
    try {
        signatureBytes = decodeProof(signature)
    } catch {
        return false
    }

    const bytes = serialize(obj)
    switch (level) {
        case 44:
            return mlDsa44Verify(bytes, signatureBytes, publicKey)
        case 65:
            return mlDsa65Verify(bytes, signatureBytes, publicKey)
        case 87:
            return mlDsa87Verify(bytes, signatureBytes, publicKey)
        default:
            return false
    }
}

export function verifyCustomData(data: TSignedData): boolean {
    const bytes = serializeCustomData(data)

    return verifySignature(data.publicKey as string, bytes, data.signature as string)
}

export function verifyAuthData(authData: { signature: string, publicKey: string, address: string }, params: IAuthParams, chainId?: string | number): boolean {
    chainId = chainId || 'W'
    const bytes = serializeAuthData(params)
    const myAddress = address({publicKey: authData.publicKey}, chainId)

    return myAddress === authData.address && verifySignature(authData.publicKey, bytes, authData.signature)
}

export function verifyWavesAuthData(authData: { signature: string, publicKey: string, address: string, timestamp: number }, params: { publicKey: string, timestamp: number }, chainId?: string | number): boolean {
    chainId = chainId || 'W'
    const bytes = serializeWavesAuthData(params)
    const myAddress = address({publicKey: authData.publicKey}, chainId)

    return myAddress === authData.address && verifySignature(authData.publicKey, bytes, authData.signature)
}

