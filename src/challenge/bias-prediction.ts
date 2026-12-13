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

export interface BiasChallengePlatform {
  targetNibble(): string
  rng: Rng
}

const webPlatform: BiasChallengePlatform = {
  targetNibble(): string {
    const index = crypto.getRandomValues(new Uint8Array(1))[0]! & 0x0f
    return HEX_NIBBLES[index]!
  },
  rng: defaultRng,
}

function parseMask(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw)) {
    throw new TypeError('predict(scenario) must return an integer bitmask, not text, bytes, a list or a boolean.')
  }
  if (raw < 0 || raw >= MASK_LIMIT) {
    throw new RangeError(`predict(scenario) must return a bitmask from 0 through ${MASK_LIMIT - 1}.`)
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

  return createBudgetedGame({
    budget: 0,
    publicLimit: 1,
    methods: {
      view: {
        counted: false,
        run(argument): WireValue {
          if (argument !== null) throw new TypeError('Call view(None).')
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
        title: won ? 'Selected mask hits the target nibble' : 'Selected mask misses the target nibble',
        detail: won
          ? 'The authoritative subset sum for this mask ends in the public target nibble.'
          : 'The authoritative subset sum for this mask ends in a different nibble.',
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
