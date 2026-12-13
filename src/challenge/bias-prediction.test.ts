import { describe, expect, it } from 'vitest'

import fixture from '../../python/fixtures/bias-scenarios.json'
import starterFile from '../../python/starters/predict.py?raw'
import solutionFile from '../../python/solutions/choose_mask.py?raw'
import { seededRng } from '../dkg/testutil.ts'
import { PYTHON_SOLUTION, PYTHON_STARTER } from '../student-challenge.ts'
import { BIAS_MASK_LIMIT, createBiasPredictionGame, type BiasChallengeMode } from './bias-prediction.ts'

const platform = (seed: string, targetNibble: string) => ({
  targetNibble: () => targetNibble,
  rng: seededRng(seed),
})

type PublicView = {
  mode: BiasChallengeMode
  target_nibble: string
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
  })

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
  })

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
  })

  it('accepts only integer masks in range and judges the selected authoritative key', async () => {
    const game = createBiasPredictionGame('naive', platform('strict-mask', 'a'))
    for (const value of ['1', true, 1.5, -1, 16, new Uint8Array([1])]) {
      expect(() => game.parseResult(value)).toThrow(/integer bitmask|0 through 15/)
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
    await expect(naive.oracles.view(null)).rejects.toThrow(/at most 1/)

    const gjkr = createBiasPredictionGame('gjkr', platform('view-gjkr', '0'))
    const gjkrView = (await gjkr.oracles.view(null)) as PublicView
    expect(gjkrView.candidate_keys).toEqual([])
    expect(gjkrView.hiding_commitments).toHaveLength(7)
    expect(PYTHON_STARTER).toBe(starterFile)
    expect(PYTHON_SOLUTION).toBe(solutionFile)
  })
})
