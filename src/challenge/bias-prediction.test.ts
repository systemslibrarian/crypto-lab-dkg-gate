import { describe, expect, it, vi } from 'vitest'

import fixture from '../../python/fixtures/bias-scenarios.json'
import messages from '../../python/fixtures/messages.json'
import starterFile from '../../python/starters/predict.py?raw'
import solutionFile from '../../python/solutions/choose_mask.py?raw'
import { seededRng } from '../dkg/testutil.ts'
import { PYTHON_SOLUTION, PYTHON_STARTER } from '../student-challenge.ts'
import {
  BIAS_CORRUPTED_DEALERS,
  BIAS_MASK_LIMIT,
  BIAS_MESSAGES,
  biasDetail,
  createBiasPredictionGame,
  webPlatform,
  type BiasChallengeMode,
} from './bias-prediction.ts'

// Each game builds a real ristretto255 ceremony. On a busy machine the loops over
// many games need more than Vitest's default five seconds.
const SLOW = 60_000

const platform = (seed: string, targetNibble: string) => ({
  targetNibble: () => targetNibble,
  rng: seededRng(seed),
})

type PublicView = {
  mode: BiasChallengeMode
  target_nibble: string
  corrupted_dealers: number
  candidate_keys: string[]
  hiding_commitments: string[]
}

function chooseMask(view: PublicView): number {
  if (view.mode === 'naive') {
    const hit = view.candidate_keys.findIndex((key) => key.endsWith(view.target_nibble))
    if (hit >= 0) return hit
  }
  return BIAS_MASK_LIMIT - 1
}

async function run(mode: BiasChallengeMode, seed: string, target: string) {
  const game = createBiasPredictionGame(mode, platform(seed, target))
  const view = (await game.oracles.view(null)) as PublicView
  const mask = chooseMask(view)
  return { view, outcome: await game.finish(game.parseResult(mask)) }
}

describe('DKG Gate bias-prediction Challenge', () => {
  it('reproduces the pinned real-Ristretto fixture independently by seed', async () => {
    expect(fixture.scenarios).toHaveLength(64)
    for (const expected of fixture.scenarios.filter((_, index) => index % 16 === 0)) {
      const naive = await run('naive', expected.seed, expected.targetNibble)
      const gjkr = await run('gjkr', expected.seed, expected.targetNibble)
      expect(naive.view.candidate_keys).toEqual(expected.candidateKeys)
      expect(gjkr.view.hiding_commitments).toEqual(expected.hidingCommitments)
    }
  }, SLOW)

  it('lets visible search win exactly when one authoritative subset key has the target suffix', async () => {
    let wins = 0
    let independentlyCountedHits = 0
    for (let seed = 0; seed < 8; seed += 1) {
      for (const target of '0123456789abcdef') {
        const { view, outcome } = await run('naive', `prediction-${seed}`, target)
        const hasHit = view.candidate_keys.some((key) => key.endsWith(target))
        independentlyCountedHits += Number(hasHit)
        wins += Number(outcome.won)
      }
    }
    expect(wins).toBe(independentlyCountedHits)
    expect(wins).toBeGreaterThan(8)
    expect(wins).toBeLessThan(128)
  }, SLOW)

  it('gives a fixed blind GJKR mask exact one-in-sixteen success over every target', async () => {
    let wins = 0
    for (let seed = 0; seed < 8; seed += 1) {
      for (const target of '0123456789abcdef') {
        const { view, outcome } = await run('gjkr', `prediction-${seed}`, target)
        expect(view.candidate_keys).toEqual([])
        expect(view.hiding_commitments).toHaveLength(7)
        wins += Number(outcome.won)
      }
    }
    expect(wins).toBe(8)
  }, SLOW)

  it('accepts only integer masks in range and judges the selected authoritative key', async () => {
    const game = createBiasPredictionGame('naive', platform('strict-mask', 'a'))
    for (const value of ['1', true, 1.5, -1, 16, new Uint8Array([1])]) {
      expect(() => game.parseResult(value)).toThrow(/integer mask|from 0 to 15/)
    }
    const view = (await game.oracles.view(null)) as PublicView
    const mask = chooseMask(view)
    const outcome = await game.finish(game.parseResult(mask))
    expect(outcome.won).toBe(view.candidate_keys[mask]!.endsWith('a'))
  })

  it('bounds the public view, keeps modes distinct and pins kit sources', async () => {
    const naive = createBiasPredictionGame('naive', platform('view-naive', '0'))
    const naiveView = (await naive.oracles.view(null)) as PublicView
    expect(naiveView.candidate_keys).toHaveLength(16)
    expect(naiveView.hiding_commitments).toEqual([])
    await expect(naive.oracles.view(null)).rejects.toThrow(BIAS_MESSAGES.viewLimit)

    const gjkr = createBiasPredictionGame('gjkr', platform('view-gjkr', '0'))
    const gjkrView = (await gjkr.oracles.view(null)) as PublicView
    expect(gjkrView.candidate_keys).toEqual([])
    expect(gjkrView.hiding_commitments).toHaveLength(7)
    expect(PYTHON_STARTER).toBe(starterFile)
    expect(PYTHON_SOLUTION).toBe(solutionFile)
  })

  it('shows the student the same sentences as the Python kit', () => {
    for (const [key, text] of Object.entries(BIAS_MESSAGES)) expect(text).toBe(messages[key as keyof typeof messages])
    const example = messages.detailExample
    expect(biasDetail(example.mask, example.lastNibble, example.targetNibble)).toBe(example.text)
    expect(BIAS_MASK_LIMIT).toBe(16)
    expect(BIAS_CORRUPTED_DEALERS).toBe(4)
  })

  it('refuses wrong masks with the exact words', () => {
    const game = createBiasPredictionGame('naive', platform('strict-words', '3'))
    for (const value of ['15', true, false, 1.5, null, [1], { mask: 1 }, new Uint8Array([1])]) {
      expect(() => game.parseResult(value)).toThrow(BIAS_MESSAGES.notInteger)
    }
    for (const value of [-1, 16, 2 ** 40, Number.MAX_SAFE_INTEGER]) {
      expect(() => game.parseResult(value)).toThrow(BIAS_MESSAGES.range)
    }
    for (const value of [0, 15, 15.0]) expect(game.parseResult(value)).toBe(value)
  })

  it('takes only view(None), only once, and ends the game at the first broken rule', async () => {
    for (const argument of [0, [], 'None', false, new Uint8Array(0), undefined]) {
      const game = createBiasPredictionGame('naive', platform('view-argument', '1'))
      await expect(game.oracles.view(argument as never)).rejects.toThrow(BIAS_MESSAGES.viewArgument)
      await expect(game.oracles.view(null)).rejects.toThrow(messages.ended)
      await expect(Promise.resolve().then(() => game.finish(game.parseResult(15)))).rejects.toThrow(messages.ended)
    }
    const twice = createBiasPredictionGame('gjkr', platform('view-twice', '1'))
    await twice.oracles.view(null)
    await expect(twice.oracles.view(null)).rejects.toThrow(BIAS_MESSAGES.viewLimit)
    await expect(Promise.resolve().then(() => twice.finish(twice.parseResult(15)))).rejects.toThrow(messages.ended)
  }, SLOW)

  it('shows the mode, the target, the dealer count and only the selected view', async () => {
    const expected = fixture.scenarios.find((item) => item.seed === 'kit-b')!
    for (const mode of ['naive', 'gjkr'] as const) {
      const game = createBiasPredictionGame(mode, platform('kit-b', 'c'))
      expect(await game.oracles.view(null)).toEqual({
        mode,
        target_nibble: 'c',
        corrupted_dealers: 4,
        candidate_keys: mode === 'naive' ? expected.candidateKeys : [],
        hiding_commitments: mode === 'gjkr' ? expected.hidingCommitments : [],
      })
    }
  }, SLOW)

  it('judges every mask by its own key and records the result', async () => {
    const keys = fixture.scenarios.find((item) => item.seed === 'kit-c')!.candidateKeys
    const target = keys[5]!.slice(-1)
    for (let mask = 0; mask < BIAS_MASK_LIMIT; mask += 1) {
      const game = createBiasPredictionGame('gjkr', platform('kit-c', target))
      const outcome = await game.finish(game.parseResult(mask))
      const last = keys[mask]!.slice(-1)
      expect(outcome.won).toBe(last === target)
      expect(outcome.title).toBe(last === target ? BIAS_MESSAGES.hitTitle : BIAS_MESSAGES.missTitle)
      expect(outcome.detail).toBe(biasDetail(mask, last, target))
      expect(outcome.record).toEqual({ mode: 'gjkr', selected_mask: mask, target_nibble: target, selected_last_nibble: last })
    }
  }, SLOW)

  it('draws a fresh uniform target with crypto.getRandomValues and fresh scalars in every page game', async () => {
    const spy = vi.spyOn(crypto, 'getRandomValues')
    const counts = new Map<string, number>()
    for (let draw = 0; draw < 1600; draw += 1) {
      const nibble = webPlatform.targetNibble()
      counts.set(nibble, (counts.get(nibble) ?? 0) + 1)
    }
    expect(spy).toHaveBeenCalledTimes(1600)
    spy.mockRestore()
    expect([...counts.keys()].sort().join('')).toBe('0123456789abcdef')
    for (const count of counts.values()) {
      expect(count).toBeGreaterThanOrEqual(50)
      expect(count).toBeLessThanOrEqual(150)
    }
    const first = (await createBiasPredictionGame('naive').oracles.view(null)) as PublicView
    const second = (await createBiasPredictionGame('naive').oracles.view(null)) as PublicView
    expect(first.candidate_keys).toHaveLength(16)
    expect(new Set([...first.candidate_keys, ...second.candidate_keys]).size).toBe(32)
    expect(() => createBiasPredictionGame('naive', { ...platform('bad', 'g'), targetNibble: () => 'g' })).toThrow(/invalid target nibble/)
    expect(() => createBiasPredictionGame('naive', { ...platform('bad', 'aa'), targetNibble: () => 'aa' })).toThrow(/invalid target nibble/)
  }, SLOW)
})
