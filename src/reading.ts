import {
  renderReadingSection,
  withReadingNotes,
  type ReadingData,
  type StudentExerciseCard,
} from 'crypto-lab-hidden-bit/experiments'

/** The five selected primary sources were read from the Master Catalog copies.
 * Registry and official-record metadata was checked on 13 December 2026. */
export const READING_DATA = {
  papers: {
    revisited: {
      url: 'https://eprint.iacr.org/2026/042',
      cite: 'Karim Baghery and Hossein Moghaddas, “Fully Secure DKG Protocols for Discrete Logarithm Revisited,” IACR Cryptology ePrint Archive, Report 2026/042, 2026',
      short: 'Baghery and Moghaddas (2026)',
      library: 'CL5039',
      checkedUtc: '2026-12-13',
    },
    wild: {
      url: 'https://eprint.iacr.org/2012/377',
      cite: 'Aniket Kate, Yizhou Huang and Ian Goldberg, “Distributed Key Generation in the Wild,” IACR Cryptology ePrint Archive, Report 2012/377, 2012',
      short: 'Kate, Huang and Goldberg (2012)',
      library: 'EP2012-0377',
      checkedUtc: '2026-12-13',
    },
    uc: {
      doi: '10.1007/978-3-540-30598-9_19',
      cite: 'Douglas Wikström, “Universally Composable DKG with Linear Number of Exponentiations,” Lecture Notes in Computer Science, 2005, pp. 263–277',
      short: 'Wikström (2005)',
      library: 'EP2004-0124',
      checkedUtc: '2026-12-13',
    },
    circular: {
      url: 'https://eprint.iacr.org/2026/2534',
      cite: 'Hanwen Feng, Yuan Lu, Tiancheng Mai and Qiang Tang, “Circular Dragon: Optimal Adaptively Secure Distributed Randomness/Key Generation and Parallel Broadcast,” IACR Cryptology ePrint Archive, Report 2026/2534, 2026',
      short: 'Feng, Lu, Mai and Tang (2026)',
      library: 'CL5901',
      checkedUtc: '2026-12-13',
    },
    lattice: {
      url: 'https://eprint.iacr.org/2025/1946',
      cite: 'Linghe Yang, Jian Liu, Jingyi Cui, Guangquan Xu, Zhongshan Li, Lei Zhang, Mingzi Zuo and Kaitai Liang, “Robust and Scalable Lattice-Based Distributed Key Generation for Asynchronous Networks,” IACR Cryptology ePrint Archive, Report 2025/1946, 2025',
      short: 'Yang et al. (2025)',
      library: 'CL6670',
      checkedUtc: '2026-12-13',
    },
  },
  exhibits: {
    'ceremony-h': [
      {
        paper: 'wild',
        why: 'The system model and protocol discussion show why an Internet deployment needs agreement and network assumptions absent from this one-tab synchronous ceremony.',
      },
    ],
    'bias-h': [
      {
        paper: 'revisited',
        why: 'The introduction revisits the GJKR bias in robust discrete-log DKG and separates statistically uniform output from more efficient protocol variants.',
      },
    ],
    'threat-h': [
      {
        paper: 'uc',
        why: 'The construction and proof make the ideal functionality and composition model explicit rather than deriving universal composability from a classroom transcript.',
      },
      {
        paper: 'circular',
        why: 'The abstract and introduction state a strongly adaptive model with resilience, setup and network conditions beyond this lab’s static adversary.',
      },
      {
        paper: 'lattice',
        why: 'The asynchronous lattice construction uses a different key family, agreement layer and post-quantum assumption set from this Ristretto lesson. Quantum computers already exist. Fault tolerance controls errors. Q-Day for this lesson would also require the scale and speed to compromise a deployed elliptic-curve system. Post-quantum designs aim to stay secure even then.',
      },
    ],
    'challenge-naive': [
      {
        paper: 'revisited',
        why: 'The abstract restates the GJKR result that this exercise measures: in the Pedersen robust DKG, an adversary can bias the distribution of the final public key.',
      },
    ],
    'challenge-gjkr': [
      {
        paper: 'revisited',
        why: 'The abstract describes the GJKR variant as fully secure and statistically unbiased: its final public key is statistically uniform, which is why no mask does better than chance here.',
      },
    ],
  },
  labels: {
    'ceremony-h': 'Exhibit 1: synchronous ceremony',
    'bias-h': 'Exhibit 3: bias and hiding',
    'threat-h': 'Security-model boundaries',
    'challenge-naive': 'Challenge: visible subset keys',
    'challenge-gjkr': 'Challenge: hiding commitments',
  },
} as const satisfies ReadingData

export function withReading(id: string, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(READING_DATA, id, card)
}

export function readingSectionMarkup(): string {
  return renderReadingSection(READING_DATA)
}
