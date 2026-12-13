import 'crypto-lab-hidden-bit/experiments/style.css'
import { mountStudentWorkspace, type StudentExercise } from 'crypto-lab-hidden-bit/experiments'

import starter from '../python/starters/predict.py?raw'
import solution from '../python/solutions/choose_mask.py?raw'
import { createBiasPredictionGame } from './challenge/bias-prediction.ts'
import { withReading } from './reading.ts'

export const PYTHON_STARTER = starter
export const PYTHON_SOLUTION = solution

const shared = {
  inputHint: 'Return one integer bitmask from zero through fifteen. Bit i says whether corrupted dealer i remains in QUAL.',
  apiHint: 'Call view(null) once. It returns mode, target_nibble, corrupted_dealers, candidate_keys and hiding_commitments. Return an integer mask from 0 through 15.',
  starter: 'function predict() { return 15; }',
  python: {
    starter: PYTHON_STARTER,
    apiHint: 'def predict(scenario) -> int calls scenario.view(None) once and returns an integer mask from 0 through 15.',
  },
  worked: {
    source: 'function predict() { return 15; }',
    pythonSource: PYTHON_SOLUTION,
    title: 'Search only when the candidate keys are visible',
    prediction: 'The visible-mode hit rate follows the measured candidate sets; with hiding commitments, this fixed all-in mask has exact one-in-sixteen success because the target nibble is fresh and uniform.',
    explanation: 'In the naive view the program selects the first public subset key ending in the target nibble. In the hiding view those keys are absent, so the same program must choose a mask without knowing its final key.',
  },
} as const

const exercises: StudentExercise<number>[] = [
  {
    id: 'challenge-naive',
    label: 'Naive view: final-key candidates visible',
    description: 'Choose a qualification mask after seeing all sixteen real subset-sum public keys.',
    ...shared,
    metric: {
      kind: 'prediction',
      explanation: 'Success is the fraction of fresh real ceremonies in which the returned mask’s authoritative subset sum ends in the fresh target nibble. The usual one-minus-fifteen-sixteenths-to-the-sixteenth expression is an independence heuristic, so the run reports the measured rate and Wilson interval.',
    },
    card: withReading('challenge-naive', {
      construction: 'The existing Ristretto Joint-Feldman-style bias exhibit with four corrupted dealers and sixteen authoritative subset sums',
      game: 'See a fresh target nibble and every candidate final public key, then return the mask selecting one candidate.',
      budget: 'One immutable public view. Wrong types and masks outside zero through fifteen fail closed.',
      predict: 'Search picks a hit whenever this ceremony has one. The independence expression is a comparison heuristic, not an exact theorem for correlated subset sums.',
      notes: ['The browser computes every candidate with the lab’s existing group implementation; Python chooses a mask and does not replace the cryptography.'],
    }),
    createGame: () => createBiasPredictionGame('naive'),
  },
  {
    id: 'challenge-gjkr',
    label: 'Hiding view: candidate keys withheld',
    description: 'Choose the same qualification mask from hiding commitments, before any candidate final key is revealed.',
    ...shared,
    metric: {
      kind: 'prediction',
      explanation: 'Each trial samples a fresh uniform target nibble independently of the fixed blind mask. Success therefore has exact probability one in sixteen; the run reports its Wilson success interval.',
    },
    card: withReading('challenge-gjkr', {
      construction: 'The exhibit’s GJKR-shaped hiding view over the same fresh Ristretto contributions',
      game: 'See the target and seven hiding commitments but no candidate final keys, then commit to one qualification mask.',
      budget: 'One immutable public view. The hidden candidate list and contribution scalars never cross the Worker bridge.',
      predict: 'The worked all-in mask succeeds with exact probability one in sixteen because the target nibble is sampled uniformly after no mask-specific key information is available.',
      notes: ['This exercise models the information boundary taught by the exhibit; it is not a second complete GJKR protocol execution or a universal-composability claim.'],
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
    goal: 'Write Python that chooses which corrupted dealers remain qualified, then measure what the commitment view lets it predict.',
    intro: 'A rushing dealer can steer a joint key only when it can see what each qualification choice will produce. Your program chooses the surviving corrupted dealers first from visible candidate keys and then from hiding commitments. The measured gap isolates the information leak without pretending the candidate keys are independent draws.',
    rules: 'Every trial samples a fresh Ristretto ceremony, four corrupted contributions and an independent uniform target nibble. Call view(None) at most once and return an integer mask from zero through fifteen. In naive mode the view includes all sixteen candidate final-key encodings. In hiding mode it includes only seven Pedersen commitments. The browser applies the mask to the authoritative subset sums and checks the final nibble.',
    runtimeHint: 'Python runs in an isolated Worker with an external deadline. Contribution scalars and hidden candidate keys remain in the browser; the Worker receives only the selected mode’s declared public view.',
    traceHint: 'The transcript records the public view and returned mask. It never records dealer scalars or a hidden candidate list.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Run the visible search and compare its measured rate with the independence heuristic.',
        'Explain why correlated subset sums make that expression a heuristic.',
        'Switch to hiding commitments and run the same program.',
        'Explain why a uniform independent target gives the blind mask an exact one-in-sixteen baseline.',
      ],
      handIn: 'Submit the Python source, run identifiers, successes and Wilson intervals for both views, plus one sentence separating this bias model from a complete GJKR deployment.',
    },
    defaultTrials: 40,
    maxTrials: 200,
    pythonKit: { href: 'dkg-gate-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'dkg-gate-bias-prediction.json',
  })
}
