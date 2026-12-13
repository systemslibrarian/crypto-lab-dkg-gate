// Tier B mutation gate for the DKG Gate Challenge. The oracle's one win/lose
// condition must move the production artifact, fail its named owner, restore
// byte-for-byte, return to the original hash, and pass again.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const sourceFile = 'src/challenge/bias-prediction.ts'
const before = 'const won = selected.hit'
const after = 'const won = !selected.hit'
const owningTest = 'accepts only integer masks in range and judges the selected authoritative key'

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

function owner() {
  return run('npx', ['vitest', 'run', 'src/challenge/bias-prediction.test.ts', '-t', owningTest])
}

function requireOwnerGreen(result, label) {
  requirePass(result, label)
  const text = output(result)
  if (!/Tests\s+1 passed\b/.test(text) || /Tests\s+1 failed\b/.test(text)) {
    throw new Error(`${label} did not run exactly one passing owner:\n${text.slice(-3000)}`)
  }
}

if (run('git', ['diff', '--quiet', 'HEAD', '--', sourceFile]).status !== 0) {
  throw new Error(`commit ${sourceFile} before running the Challenge mutation`)
}

const original = readFileSync(sourceFile, 'utf8')
if (original.split(before).length !== 2) throw new Error('the win-condition source anchor must occur exactly once')

build('baseline build')
const baselineHash = artifactHash()
requireOwnerGreen(owner(), 'baseline owner')

let mutationFailure
let restorationFailure
let mutantHash
let failureExcerpt = []
try {
  writeFileSync(sourceFile, original.replace(before, after))
  const diff = output(run('git', ['diff', '--no-ext-diff', '--', sourceFile], 60_000))
  if (!diff.trim()) throw new Error('mutation produced no source diff')
  build('win-condition mutant build')
  mutantHash = artifactHash()
  if (mutantHash === baselineHash) throw new Error('production artifact hash did not move')
  const result = owner()
  const text = output(result)
  if (result.status === 0) throw new Error('the inverted win condition survived its owner')
  if (!text.includes(owningTest) || !/Tests\s+1 failed\b/.test(text)) {
    throw new Error(`the named owner did not fail exactly once:\n${text.slice(-3000)}`)
  }
  failureExcerpt = text
    .split('\n')
    .filter((line) => /AssertionError|expected|received|FAIL/.test(line))
    .slice(0, 8)
} catch (error) {
  mutationFailure = error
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
if (mutationFailure) throw mutationFailure
requireOwnerGreen(owner(), 'restored owner')

writeFileSync(
  'challenge-mutation-evidence.json',
  `${JSON.stringify(
    {
      name: 'authoritative final-nibble win check inverted',
      sourceFile,
      owningTest,
      baselineHash,
      mutantHash,
      sourceDiffNonEmpty: true,
      artifactHashMoved: true,
      owningTestFailed: true,
      failureExcerpt,
      restoredGreen: true,
    },
    null,
    2,
  )}\n`,
)
console.info('caught 1/1 Tier B Challenge mutation; source and production artifact restored exactly')
