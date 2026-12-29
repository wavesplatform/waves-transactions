import {base58Decode, crypto, publicKey} from '@waves/ts-lib-crypto'
import {commitToGeneration, signTx} from '../../src'
import {checkProtoSerializeDeserialize, validateTxSignature} from '../utils'
import {cgt} from './expected/proto/commit-to-generation.tx'

describe('commitToGeneration', () => {
    const privateKey = {privateKey: 'YkoCJDT4eLtCv5ynNAc4gmZo8ELM9bEbBXsEtGTWrCc'}

    it('should build from minimal set of params', () => {
        const tx = commitToGeneration({generationPeriodStart: 2941}, privateKey)
        expect(tx).toMatchObject({generationPeriodStart: 2941, fee: 10000000, chainId: 87, version: 1})
        expect(tx.endorserPublicKey).toBeTruthy()
        expect(tx.commitmentSignature).toBeTruthy()
    })

    const {blsVerify} = crypto({output: 'Bytes'})

    it.each([privateKey, 'new generic seed for signing'])('binds the BLS commitment to the sender after feature 27 (%#)', signer => {
        const tx = commitToGeneration({generationPeriodStart: 2941}, signer)
        const key = base58Decode(tx.endorserPublicKey)
        const signature = base58Decode(tx.commitmentSignature)
        const sender = base58Decode(tx.senderPublicKey)
        // Node mkPopMessage: endorser key, big-endian height (2941 = 0x0b7d), sender key.
        const legacy = Uint8Array.of(...key, 0, 0, 0x0b, 0x7d)

        expect(blsVerify(key, Uint8Array.of(...legacy, ...sender), signature)).toBe(true)
        expect(blsVerify(key, legacy, signature)).toBe(false)
        expect(blsVerify(key, Uint8Array.of(...legacy, ...base58Decode(publicKey('other sender'))), signature)).toBe(false)
        expect(blsVerify(key, Uint8Array.of(...key, 0, 0, 0x0b, 0x7e, ...sender), signature)).toBe(false)
    })

    it('uses the transaction sender even when another account signs', () => {
        const senderPublicKey = publicKey('scripted account')
        const tx = commitToGeneration({generationPeriodStart: 0x01020304, senderPublicKey}, privateKey)
        const key = base58Decode(tx.endorserPublicKey)
        const message = Uint8Array.of(...key, 1, 2, 3, 4, ...base58Decode(senderPublicKey))

        expect(blsVerify(key, message, base58Decode(tx.commitmentSignature))).toBe(true)
    })

    it('reproduces the 5.1.0 commitment before feature 27 without adding a wire field', () => {
        const tx = commitToGeneration({generationPeriodStart: 2941, senderBound: false}, privateKey)

        expect(tx.commitmentSignature).toBe('zoc2yex9BfSddbRQ6NyGCy24hTd8B1f7uiA5egFb6WUWi37XUKTNtzJR4uXFjKZwcpmPbDLUnqgeQSzUvxvDAe5EicsMVBPhMaQuuqdtgerJwDh7DTFXM6nkGtjt8KcV7CR')
        expect(tx).not.toHaveProperty('senderBound')
        expect(validateTxSignature(tx, 0)).toBe(true)
    })

    it('keeps a supplied commitment when adding a second proof through signTx', () => {
        const tx = commitToGeneration({generationPeriodStart: 2941, senderBound: false}, privateKey)
        const signed = signTx(tx, 'second signer')

        expect(signed).toMatchObject({
            id: tx.id,
            endorserPublicKey: tx.endorserPublicKey,
            commitmentSignature: tx.commitmentSignature,
        })
        expect(signed.proofs).toHaveLength(2)
    })

    it('Should get correct signature', () => {
        const tx = commitToGeneration({generationPeriodStart: 2941}, privateKey)
        expect(validateTxSignature(tx, 0)).toBeTruthy()
    })

    it('Should sign correctly with seed', () => {
        const tx = commitToGeneration({generationPeriodStart: 2941}, 'new generic seed for signing')
        expect(validateTxSignature(tx, 0)).toBeTruthy()
    })
})

describe('serialize/deserialize commit to generation tx', () => {
    Object.entries(cgt).forEach(([name, {Bytes, Json}]) =>
        it(name, () => {
            checkProtoSerializeDeserialize({Json: Json, Bytes: Bytes})
        }))
})
