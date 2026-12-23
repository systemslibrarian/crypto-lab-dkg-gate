import {
  createBudgetedGame,
  type StudentGame,
  type WireValue,
} from 'crypto-lab-hidden-bit/experiments'

import { runBiasAttack, type BiasResult } from '../dkg/bias.ts'
import { defaultRng, pointHex, type Rng } from '../dkg/group.ts'

export type BiasChallengeMode = 'naive' | 'gjkr'

const HONEST_DEALERS = 3
const CORRUPTED_DEALERS = 4
const MASK_LIMIT = 1 << CORRUPTED_DEALERS
const HEX_NIBBLES = '0123456789abcdef'

/** Every sentence the game shows a student. The Python kit uses the same words (python/fixtures/messages.json). */
export const BIAS_MESSAGES = {
  notInteger: 'predict(scenario) must return an integer mask from 0 to 15, not text, bytes, a list or True/False.',
  range: 'predict(scenario) must return a mask from 0 to 15.',
  viewArgument: 'Call scenario.view(None). The view method takes one argument, and it must be None.',
  viewLimit: 'Call scenario.view(None) only once in a game. A second call ends the game as an error.',
  hitTitle: 'Your mask hits the target nibble',
  missTitle: 'Your mask misses the target nibble',
} as const

/** The result line for one finished game: which mask, which last hex digit, which target. */
export function biasDetail(mask: number, lastNibble: string, targetNibble: string): string {
  return `The final public key for mask ${mask} ends in "${lastNibble}". The target nibble was "${targetNibble}".`
}

export interface BiasChallengePlatform {
  targetNibble(): string
  rng: Rng
}

/** The page's own platform: a fresh target from crypto.getRandomValues and fresh scalars from the lab's crypto RNG. */
export const webPlatform: BiasChallengePlatform = {
  targetNibble(): string {
    const index = crypto.getRandomValues(new Uint8Array(1))[0]! & 0x0f
    return HEX_NIBBLES[index]!
  },
  rng: defaultRng,
}

function parseMask(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw)) {
    throw new TypeError(BIAS_MESSAGES.notInteger)
  }
  if (raw < 0 || raw >= MASK_LIMIT) {
    throw new RangeError(BIAS_MESSAGES.range)
  }
  return raw
}

function publicView(result: BiasResult): WireValue {
  return {
    mode: result.mode,
    target_nibble: result.targetNibble,
    corrupted_dealers: result.adversary.length,
    candidate_keys: result.mode === 'naive' ? result.candidates.map((candidate) => candidate.hex) : [],
    hiding_commitments:
      result.mode === 'gjkr'
        ? [...result.honest.map((dealer) => pointHex(dealer.pedersenC0)), ...result.adversary.map((dealer) => pointHex(dealer.pedersenC0))]
        : [],
  }
}

/** A fresh mask-prediction game over the exhibit's real Ristretto subset sums. */
export function createBiasPredictionGame(
  mode: BiasChallengeMode,
  platform: BiasChallengePlatform = webPlatform,
): StudentGame<number> {
  const targetNibble = platform.targetNibble()
  if (!HEX_NIBBLES.includes(targetNibble) || targetNibble.length !== 1) {
    throw new Error('The bias-game platform returned an invalid target nibble.')
  }
  const result = runBiasAttack(HONEST_DEALERS, CORRUPTED_DEALERS, targetNibble, mode, platform.rng)
  let views = 0

  return createBudgetedGame({
    budget: 0,
    // The game counts view calls itself, to say the rule in its own words; the
    // shared limit is one higher so that it never answers first.
    publicLimit: 2,
    methods: {
      view: {
        counted: false,
        run(argument): WireValue {
          views += 1
          if (views > 1) throw new Error(BIAS_MESSAGES.viewLimit)
          if (argument !== null) throw new TypeError(BIAS_MESSAGES.viewArgument)
          return publicView(result)
        },
      },
    },
    parseResult: parseMask,
    judge(mask) {
      const selected = result.candidates[mask]!
      const won = selected.hit
      return {
        won,
        title: won ? BIAS_MESSAGES.hitTitle : BIAS_MESSAGES.missTitle,
        detail: biasDetail(mask, selected.hex.slice(-1), targetNibble),
        record: {
          mode,
          selected_mask: mask,
          target_nibble: targetNibble,
          selected_last_nibble: selected.hex.slice(-1),
        },
      }
    },
  })
}

export const BIAS_MASK_LIMIT = MASK_LIMIT
export const BIAS_CORRUPTED_DEALERS = CORRUPTED_DEALERS
