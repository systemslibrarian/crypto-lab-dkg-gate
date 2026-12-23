// Mutation gate for the DKG Gate Challenge. Each deliberate mistake breaks one
// part of the win rule, one limit, the fresh randomness or one value of the
// view. Each must move the production artifact and fail its named owner test;
// then the source is restored byte for byte, the original hash returns, and
// every owner passes again.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const sourceFile = 'src/challenge/bias-prediction.ts'
const RANGE = 'if (raw < 0 || raw >= MASK_LIMIT) {'
const TARGET = 'const index = crypto.getRandomValues(new Uint8Array(1))[0]! & 0x0f'
export const mutations = [
  {
    name: 'authoritative final-nibble win check inverted',
    before: 'const won = selected.hit',
    after: 'const won = !selected.hit',
    owningTest: 'accepts only integer masks in range and judges the selected authoritative key',
  },
  {
    name: 'judges the key of mask 0 instead of the returned mask',
    before: 'const selected = result.candidates[mask]!',
    after: 'const selected = result.candidates[0]!',
    owningTest: 'judges every mask by its own key and records the result',
  },
  {
    name: 'a fractional mask is accepted',
    before: "if (typeof raw !== 'number' || !Number.isInteger(raw)) {",
    after: "if (typeof raw !== 'number') {",
    owningTest: 'refuses wrong masks with the exact words',
  },
  {
    name: 'mask -1 is accepted',
    before: RANGE,
    after: 'if (raw < -1 || raw >= MASK_LIMIT) {',
    owningTest: 'refuses wrong masks with the exact words',
  },
  {
    name: 'mask 16 is accepted',
    before: RANGE,
    after: 'if (raw < 0 || raw > MASK_LIMIT) {',
    owningTest: 'refuses wrong masks with the exact words',
  },
  {
    name: 'a second view call is allowed',
    before: 'if (views > 1) throw new Error(BIAS_MESSAGES.viewLimit)',
    after: 'if (views > 2) throw new Error(BIAS_MESSAGES.viewLimit)',
    owningTest: 'takes only view(None), only once, and ends the game at the first broken rule',
  },
  {
    name: 'view accepts an argument other than None',
    before: 'if (argument !== null) throw new TypeError(BIAS_MESSAGES.viewArgument)',
    after: 'if (argument === 0) throw new TypeError(BIAS_MESSAGES.viewArgument)',
    owningTest: 'takes only view(None), only once, and ends the game at the first broken rule',
  },
  {
    name: 'the target nibble takes only eight values',
    before: TARGET,
    after: 'const index = crypto.getRandomValues(new Uint8Array(1))[0]! & 0x07',
    owningTest: 'draws a fresh uniform target with crypto.getRandomValues and fresh scalars in every page game',
  },
  {
    name: 'the target nibble comes from Math.random',
    before: TARGET,
    after: 'const index = Math.floor(Math.random() * 16)',
    owningTest: 'draws a fresh uniform target with crypto.getRandomValues and fresh scalars in every page game',
  },
  {
    name: 'every page game uses the same scalars',
    before: 'rng: defaultRng,',
    after: 'rng: (len: number) => defaultRng(len).fill(7),',
    owningTest: 'draws a fresh uniform target with crypto.getRandomValues and fresh scalars in every page game',
  },
  {
    name: 'the platform target is not checked',
    before: "if (!HEX_NIBBLES.includes(targetNibble) || targetNibble.length !== 1) {",
    after: 'if (false) {',
    owningTest: 'draws a fresh uniform target with crypto.getRandomValues and fresh scalars in every page game',
  },
  {
    name: 'the hiding view also shows the candidate keys',
    before: "candidate_keys: result.mode === 'naive' ? result.candidates.map((candidate) => candidate.hex) : [],",
    after: 'candidate_keys: result.candidates.map((candidate) => candidate.hex),',
    owningTest: 'shows the mode, the target, the dealer count and only the selected view',
  },
  {
    name: 'the commitments go to the wrong view',
    before: "result.mode === 'gjkr'",
    after: "result.mode !== 'gjkr'",
    owningTest: 'shows the mode, the target, the dealer count and only the selected view',
  },
  {
    name: 'the view shows a fixed target nibble',
    before: 'target_nibble: result.targetNibble,',
    after: "target_nibble: '0',",
    owningTest: 'shows the mode, the target, the dealer count and only the selected view',
  },
  {
    name: 'the view shows the wrong number of corrupted dealers',
    before: 'corrupted_dealers: result.adversary.length,',
    after: 'corrupted_dealers: 3,',
    owningTest: 'shows the mode, the target, the dealer count and only the selected view',
  },
  {
    name: 'the view shows the wrong mode',
    before: 'mode: result.mode,',
    after: "mode: 'naive',",
    owningTest: 'shows the mode, the target, the dealer count and only the selected view',
  },
  {
    name: 'three corrupted dealers instead of four',
    before: 'const CORRUPTED_DEALERS = 4',
    after: 'const CORRUPTED_DEALERS = 3',
    owningTest: 'shows the student the same sentences as the Python kit',
  },
  {
    name: 'a refusal says something else than the kit',
    before: "range: 'predict(scenario) must return a mask from 0 to 15.',",
    after: "range: 'predict(scenario) must return a mask from 0 through 15.',",
    owningTest: 'shows the student the same sentences as the Python kit',
  },
  {
    name: 'the result title does not follow the result',
    before: 'title: won ? BIAS_MESSAGES.hitTitle : BIAS_MESSAGES.missTitle,',
    after: 'title: BIAS_MESSAGES.hitTitle,',
    owningTest: 'judges every mask by its own key and records the result',
  },
  {
    name: 'the result line shows the target as the key digit',
    before: 'detail: biasDetail(mask, selected.hex.slice(-1), targetNibble),',
    after: 'detail: biasDetail(mask, targetNibble, targetNibble),',
    owningTest: 'judges every mask by its own key and records the result',
  },
  {
    name: 'the record shows the target as the key digit',
    before: 'selected_last_nibble: selected.hex.slice(-1),',
    after: 'selected_last_nibble: targetNibble,',
    owningTest: 'judges every mask by its own key and records the result',
  },
]

function run(command, args, timeout = 300_000) {
  return spawnSync(command, args, {
    encoding: 'utf8',
    env: { ...process.env, CI: '1', NO_COLOR: '1' },
    maxBuffer: 32 * 1024 * 1024,
    timeout,
  })
}

function output(result) {
  return `${result.stdout ?? ''}${result.stderr ?? ''}`
}

function requirePass(result, label) {
  if (result.status !== 0 || result.error || result.signal) {
    throw new Error(`${label} failed (status ${result.status}, signal ${result.signal ?? 'none'}):\n${output(result).slice(-4000)}`)
  }
}

function build(label) {
  requirePass(run('npm', ['run', 'build']), label)
}

function artifactHash() {
  const hash = createHash('sha256')
  const walk = (directory) => {
    for (const entry of readdirSync(directory).sort()) {
      const path = join(directory, entry)
      if (statSync(path).isDirectory()) walk(path)
      else hash.update(path).update(readFileSync(path))
    }
  }
  walk('dist')
  return hash.digest('hex')
}

const escapeName = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function owner(owningTest) {
  return run('npx', ['vitest', 'run', 'src/challenge/bias-prediction.test.ts', '-t', escapeName(owningTest)])
}

function requireOwnerGreen(result, label) {
  requirePass(result, label)
  const text = output(result)
  if (!/Tests\s+1 passed\b/.test(text) || /Tests\s+1 failed\b/.test(text)) {
    throw new Error(`${label} did not run exactly one passing owner:\n${text.slice(-3000)}`)
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) main()

function main() {
  if (run('git', ['diff', '--quiet', 'HEAD', '--', sourceFile]).status !== 0) {
    throw new Error(`commit ${sourceFile} before running the Challenge mutations`)
  }
  const original = readFileSync(sourceFile, 'utf8')
  for (const mutation of mutations) {
    if (original.split(mutation.before).length !== 2) throw new Error(`the source anchor of "${mutation.name}" must occur exactly once`)
  }
  const owners = [...new Set(mutations.map((mutation) => mutation.owningTest))]

  build('baseline build')
  const baselineHash = artifactHash()
  for (const name of owners) requireOwnerGreen(owner(name), `baseline owner "${name}"`)

  const results = []
  let restorationFailure
  try {
    for (const mutation of mutations) {
      writeFileSync(sourceFile, original.replace(mutation.before, mutation.after))
      const diff = output(run('git', ['diff', '--no-ext-diff', '--', sourceFile], 60_000))
      if (!diff.trim()) throw new Error(`"${mutation.name}" produced no source diff`)
      build(`mutant build: ${mutation.name}`)
      const mutantHash = artifactHash()
      if (mutantHash === baselineHash) throw new Error(`"${mutation.name}": the production artifact hash did not move`)
      const result = owner(mutation.owningTest)
      const text = output(result)
      const caught = result.status !== 0 && text.includes(mutation.owningTest) && /Tests\s+1 failed\b/.test(text)
      results.push({
        name: mutation.name,
        owningTest: mutation.owningTest,
        mutantHash,
        caught,
        failureExcerpt: text.split('\n').filter((line) => /AssertionError|expected|received|FAIL/.test(line)).slice(0, 6),
      })
      console.info(`${caught ? 'caught' : 'MISSED'}: ${mutation.name}`)
      writeFileSync(sourceFile, original)
    }
  } finally {
    writeFileSync(sourceFile, original)
    try {
      if (readFileSync(sourceFile, 'utf8') !== original) throw new Error('source did not restore byte-for-byte')
      build('restored build')
      if (artifactHash() !== baselineHash) throw new Error('restored production hash differs from baseline')
    } catch (error) {
      restorationFailure = error
    }
  }
  if (restorationFailure) throw restorationFailure
  for (const name of owners) requireOwnerGreen(owner(name), `restored owner "${name}"`)

  const allKilled = results.length === mutations.length && results.every((result) => result.caught)
  writeFileSync(
    'challenge-mutation-evidence.json',
    `${JSON.stringify(
      {
        sourceFile,
        sourceSha256: createHash('sha256').update(original).digest('hex'),
        baselineHash,
        allKilled,
        restoredGreen: true,
        mutations: results,
      },
      null,
      2,
    )}\n`,
  )
  const caught = results.filter((result) => result.caught).length
  console.info(`caught ${caught}/${mutations.length} Challenge mutations; source and production artifact restored exactly`)
  if (!allKilled) process.exit(1)
}
