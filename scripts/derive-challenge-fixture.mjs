import { mkdirSync, writeFileSync } from 'node:fs'

import { runBiasAttack } from '../src/dkg/bias.ts'
import { pointHex } from '../src/dkg/group.ts'
import { seededRng } from '../src/dkg/testutil.ts'

const seeds = ['kit-a', 'kit-b', 'kit-c', 'kit-d']
const scenarios = seeds.flatMap((seed) => {
  const result = runBiasAttack(3, 4, '0', 'naive', seededRng(seed))
  const candidateKeys = result.candidates.map((candidate) => candidate.hex)
  const hidingCommitments = [
    ...result.honest.map((dealer) => pointHex(dealer.pedersenC0)),
    ...result.adversary.map((dealer) => pointHex(dealer.pedersenC0)),
  ]
  return [...'0123456789abcdef'].map((targetNibble) => ({
    seed,
    targetNibble,
    candidateKeys,
    hidingCommitments,
  }))
})

const fixture = {
  group: 'ristretto255',
  honestDealers: 3,
  corruptedDealers: 4,
  maskLimit: 16,
  scenarios,
}

const directory = new URL('../python/fixtures/', import.meta.url)
mkdirSync(directory, { recursive: true })
writeFileSync(new URL('bias-scenarios.json', directory), `${JSON.stringify(fixture, null, 2)}\n`)
console.info(`wrote ${scenarios.length} independently target-labeled Ristretto scenarios`)
