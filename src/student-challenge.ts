import 'crypto-lab-hidden-bit/experiments/style.css'
import { mountStudentWorkspace, type StudentExercise } from 'crypto-lab-hidden-bit/experiments'

import starter from '../python/starters/predict.py?raw'
import solution from '../python/solutions/choose_mask.py?raw'
import { createBiasPredictionGame } from './challenge/bias-prediction.ts'
import { withReading } from './reading.ts'

export const PYTHON_STARTER = starter
export const PYTHON_SOLUTION = solution

const shared = {
  inputHint: 'Return one whole number from 0 to 15. Bit 0 keeps P4 in QUAL, bit 1 keeps P5, bit 2 keeps P6 and bit 3 keeps P7. For example, 15 keeps all four and 0 keeps none.',
  apiHint: 'Call scenario.view(None) once. It returns a dict with mode, target_nibble, corrupted_dealers, candidate_keys and hiding_commitments. In the naive view, candidate_keys[m] is the final public key for mask m. Return an int from 0 to 15.',
  starter: 'function predict() { return 15; }',
  python: {
    starter: PYTHON_STARTER,
    apiHint: 'def predict(scenario) -> int: call scenario.view(None) once and return a mask from 0 to 15. In the naive view, view["candidate_keys"][m] is the final public key for mask m.',
  },
  worked: {
    source: 'function predict() { return 15; }',
    pythonSource: PYTHON_SOLUTION,
    title: 'Search the keys when you can see them; choose blind when they are hidden',
    prediction: 'Naive view: the program wins whenever at least one of the sixteen keys ends in the target nibble. That happens in about 64% of games; 1 − (15/16)^16 ≈ 64% is a close guide. Hiding view: exactly 1 in 16 (6.25%), for this program and for every other program.',
    explanation: 'In the naive view the program plays the rushing adversary of Exhibit 3. It sees every contribution before QUAL is fixed, so all sixteen final keys are known in advance, and it returns the first mask m whose key candidate_keys[m] ends in the target nibble. With the GJKR fix the program sees only hiding commitments, which say nothing about the keys. The target is a fresh random hex digit, so every mask hits it with probability exactly 1 in 16. The fix leaves the choice in place; it removes the information needed to aim it.',
  },
} as const

const exercises: StudentExercise<number>[] = [
  {
    id: 'challenge-naive',
    label: 'Naive view: final-key candidates visible',
    description: 'Choose which corrupted dealers stay in QUAL after seeing all sixteen possible final public keys.',
    ...shared,
    metric: {
      kind: 'prediction',
      explanation: 'Success rate = games in which the final public key for your mask ends in the target nibble, divided by completed games. Every game is a fresh ceremony with a fresh target. The value 1 − (15/16)^16 ≈ 64% assumes that the last hex digits of the sixteen keys are independent. They come from related sums, so use it as a guide, not as an exact value.',
    },
    card: withReading('challenge-naive', {
      construction: 'Exhibit 3 without the fix: three honest dealers (P1 to P3) and four corrupted dealers (P4 to P7) on ristretto255',
      game: 'You see a fresh target nibble and all sixteen possible final public keys. Return a mask that says which corrupted dealers stay in QUAL.',
      budget: 'One call to scenario.view(None). A second call, any other argument, an answer that is not a whole number, or a mask outside 0 to 15 ends the game as an error.',
      predict: 'In what fraction of games does at least one of the sixteen keys end in the target nibble? Work it out before you run.',
      notes: ['The page computes every key with the lab’s own ristretto255 code. Your program only chooses the mask.'],
    }),
    createGame: () => createBiasPredictionGame('naive'),
  },
  {
    id: 'challenge-gjkr',
    label: 'Hiding view: candidate keys withheld',
    description: 'Choose the same kind of mask when you see only hiding commitments and none of the possible final keys.',
    ...shared,
    metric: {
      kind: 'prediction',
      explanation: 'Success rate = games in which the final public key for your mask ends in the target nibble, divided by completed games. The commitments say nothing about the keys, and the target is a fresh random hex digit, so every program succeeds with probability exactly 1 in 16 (6.25%).',
    },
    card: withReading('challenge-gjkr', {
      construction: 'Exhibit 3 with the GJKR fix: before QUAL is fixed, each dealer publishes only a hiding Pedersen commitment C₀ = a₀·G + b₀·H',
      game: 'You see a fresh target nibble and the seven commitments of P1 to P7, but no possible final keys. Return a mask that says which corrupted dealers stay in QUAL.',
      budget: 'One call to scenario.view(None). A second call, any other argument, an answer that is not a whole number, or a mask outside 0 to 15 ends the game as an error.',
      predict: 'Can any program do better than 1 in 16 here? Does your answer depend on the mask it chooses?',
      notes: ['This exercise models what the adversary knows under the GJKR fix. It is not a run of the complete GJKR protocol.'],
    }),
    createGame: () => createBiasPredictionGame('gjkr'),
  },
]

export function mountDkgGateChallenge(panel: HTMLElement): void {
  panel.classList.add('student-workspace')
  panel.setAttribute('aria-label', 'Challenge')
  mountStudentWorkspace(panel, {
    exercises,
    kind: 'Predict',
    level: 'Advanced',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Write Python that chooses which corrupted dealers stay in QUAL so that the final public key ends in a target hex digit. Then measure how often it works when the keys are visible and when they are hidden.',
    intro: 'In Exhibit 3 a rushing adversary, one that sees every contribution before it acts, steers the joint key. It controls four corrupted dealers and can knock any of them out of QUAL (the dealers whose contributions are added into the key), so sixteen final keys are possible. Your program plays this adversary: it gets a target nibble (one hex digit, 0 to f) and chooses which of its dealers stay. In the naive view it sees all sixteen possible keys first; in the hiding view it sees only hiding commitments.',
    rules: 'Every game is a fresh ceremony: three honest dealers (P1 to P3), four corrupted dealers (P4 to P7), fresh random secrets and a fresh random target nibble. Call scenario.view(None) once. Return a mask from 0 to 15: bit 0 keeps P4 in QUAL, bit 1 keeps P5, bit 2 keeps P6 and bit 3 keeps P7. In the naive view, candidate_keys[m] is the final public key for mask m. In the hiding view, candidate_keys is empty and hiding_commitments lists the commitments of P1 to P7. You win a game when the final public key for your mask ends in the target nibble (its last hex digit).',
    runtimeHint: 'Your Python runs in a separate, isolated worker, with a limit of 4 seconds per game. The secrets and the hidden keys stay in the page; your program receives only the view of the selected exercise.',
    traceHint: 'This box shows the view your program received in the last completed game. It never shows the dealer secrets or the hidden keys.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Predict the success rate in the naive view, then run the worked program with 200 games.',
        'Explain why 1 − (15/16)^16 is only a guide here: the sixteen keys are sums of the same few contributions.',
        'Switch to the hiding view and run the same program with 200 games.',
        'Explain why no program can do better than 1 in 16 in the hiding view.',
      ],
      handIn: 'Hand in your Python code, the success rate and Wilson interval for both views, and one sentence on how this model differs from a complete GJKR ceremony.',
    },
    defaultTrials: 40,
    maxTrials: 200,
    pythonKit: { href: 'dkg-gate-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'dkg-gate-bias-prediction.json',
  })
}
