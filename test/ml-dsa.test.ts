import { ml_dsa44, ml_dsa65, ml_dsa87 } from '@noble/post-quantum/ml-dsa.js'
import { base58Encode, base64Decode } from '@waves/ts-lib-crypto'
import { mlDsaSignTx, mlDsaVerify, protoSerialize, serialize, signTx, sponsorship, updateAssetInfo, verify } from '../src'
import { exampleTxs } from './exampleTxs'
import { sponsorshipMinimalParams, updateAssetInfoMinimalParams } from './minimalParams'

const seed = 'df3dd6d884714288a39af0bd973a1771c9f00f168cf040d6abb6a50dd5e055d8'
const transactions = [
    ...Object.values(exampleTxs).map(tx => signTx(tx as any, seed)),
    sponsorship({ ...sponsorshipMinimalParams, timestamp: 1542539421644 }, seed),
    updateAssetInfo({ ...updateAssetInfoMinimalParams, timestamp: 1542539421660 }, seed),
] as any[]

const algorithms = [
    { name: 'ML-DSA-44', level: 44 as const, algorithm: ml_dsa44 },
    { name: 'ML-DSA-65', level: 65 as const, algorithm: ml_dsa65 },
    { name: 'ML-DSA-87', level: 87 as const, algorithm: ml_dsa87 },
]

describe.each(algorithms)('$name transaction signatures', ({ name, level, algorithm }) => {
    const keySeed = Uint8Array.from({ length: algorithm.lengths.seed! }, (_, index) => index)
    const { publicKey, secretKey } = algorithm.keygen(keySeed)

    transactions.forEach(tx => {
        it(`signs and verifies transaction type ${tx.type}`, () => {
            const unsignedTx = { ...tx, proofs: [] }
            const signedTx = mlDsaSignTx(unsignedTx, secretKey, level)

            expect(signedTx.proofs).toHaveLength(1)
            const [proof] = signedTx.proofs
            expect(proof).toMatch(/^base64:/)
            expect(algorithm.verify(base64Decode(proof!.slice(7)), serialize(unsignedTx), publicKey)).toBe(true)
            expect(mlDsaVerify(signedTx, publicKey, level)).toBe(true)
        })
    })

    it('rejects exchange orders passed by JavaScript callers', () => {
        const order = exampleTxs[7].order2
        // @ts-expect-error ML-DSA signing only accepts transactions.
        expect(() => mlDsaSignTx(order, secretKey, level)).toThrow(TypeError)
        // @ts-expect-error ML-DSA verification only accepts transactions.
        expect(mlDsaVerify(order, publicKey, level)).toBe(false)
    })

    it('does not overwrite an existing proof at index 0', () => {
        expect(() => mlDsaSignTx(transactions[0], secretKey, level, 0)).toThrow('Proof at index 0 already exists.')
    })

    it('appends a proof and preserves the existing Curve25519 proof through a protobuf round trip', () => {
        const [tx] = transactions.slice(-1)
        const proofN = tx.proofs.length
        const signed = mlDsaSignTx(tx, secretKey, level)
        const decoded = protoSerialize.protoBytesToSignedTx(protoSerialize.signedTxToProtoBytes(signed))

        expect(decoded.proofs).toEqual(signed.proofs)
        expect(tx.proofs).toHaveLength(proofN)
        expect(signed.proofs.slice(0, proofN)).toEqual(tx.proofs)
        expect(verify(decoded)).toBe(true)
        expect(mlDsaVerify(decoded, publicKey, level, proofN)).toBe(true)
    })

    it('fills gaps for an explicit slot and accepts earlier Base58 proofs', () => {
        const signed = mlDsaSignTx({ ...transactions[0], proofs: [] }, secretKey, level, 2)

        expect(signed.proofs.slice(0, 2)).toEqual(['', ''])
        expect(mlDsaVerify(signed, publicKey, level, 2)).toBe(true)
        signed.proofs[2] = base58Encode(base64Decode(signed.proofs[2].slice(7)))
        expect(mlDsaVerify(signed, publicKey, level, 2)).toBe(true)
    })

    it('rejects a proof index beyond the broadcast limit', () => {
        expect(() => mlDsaSignTx(transactions[0], secretKey, level, 8)).toThrow(RangeError)
    })
})
