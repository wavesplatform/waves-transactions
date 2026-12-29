const assert = require('node:assert/strict')
const {execFileSync} = require('node:child_process')
const {test} = require('node:test')
const {setTimeout: delay} = require('node:timers/promises')
const {commitToGeneration} = require('../../dist')

// Public fixture for the disposable Docker chain only.
// https://github.com/wavesplatform/Waves/blob/v1.7.0/docker/private/README.md
const seed = 'waves private node seed with waves tokens'

function docker(...args) {
    return execFileSync('docker', args, {encoding: 'utf8'}).trim()
}

async function waitFor(url) {
    for (let attempt = 0; attempt < 120; attempt++) {
        const response = await fetch(url, {signal: AbortSignal.timeout(2000)}).catch(() => null)
        if (response?.ok) return response.json()
        await delay(500)
    }
    throw new Error(`Timed out waiting for ${url}`)
}

for (const [version, senderBound] of [['v1.6.7', false], ['v1.7.0', true]]) {
    test(`CommitToGeneration on ${version}`, async t => {
        const id = docker('run', '--rm', '-d', '-p', '127.0.0.1::6869', `wavesplatform/waves-private-node:${version}`)
        t.after(() => { docker('stop', '-t', '3', id) })
        const base = 'http://' + docker('port', id, '6869/tcp')
        const {features} = await waitFor(base + '/activation/status')
        assert.equal(features.some(f => f.id === 27 && f.blockchainStatus === 'ACTIVATED'), senderBound)

        const {nextGenerationPeriod} = await waitFor(base + '/blockchain/finality')
        const params = {chainId: 'R', generationPeriodStart: nextGenerationPeriod.start}
        const broadcast = tx => fetch(base + '/transactions/broadcast', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(tx),
        })

        const wrong = await broadcast(commitToGeneration({...params, senderBound: !senderBound}, seed))
        assert.equal(wrong.status, 400)
        assert.match((await wrong.json()).message, /invalid commitment signature/i)

        // Exercise the default builder on the activated network.
        const tx = commitToGeneration(senderBound ? params : {...params, senderBound: false}, seed)
        const response = await broadcast(tx)
        assert.equal(response.status, 200, await response.text())
        const confirmed = await waitFor(base + '/transactions/info/' + tx.id)
        assert.equal(confirmed.commitmentSignature, tx.commitmentSignature)
    })
}
