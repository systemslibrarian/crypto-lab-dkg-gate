import {
  withReadingNotes,
  type ReadingData,
  type ReadingPaper,
  type StudentExerciseCard,
} from 'crypto-lab-hidden-bit/experiments'
import readingList from './reading.json'

/** One record of src/reading.json, the page's Further reading list. That list is written into
 * index.html and README.md by scripts/reading-sync.mjs (npm run reading:write). The five
 * primary sources dated 13 December 2026 were read from the Master Catalog copies, and their
 * registry and official-record metadata was checked that day. The four papers dated 24 December
 * 2026 were checked against OpenAlex (docs/doi-verification.json). */
export interface ReadingRecord {
  readonly label: string
  readonly citation: string
  readonly doi: string | null
  readonly officialSource?: string
  readonly linkLabel?: string
  readonly noDoiReason?: string
  readonly catalogId: string
  readonly checkedUtc: string
  readonly note: string
}

export const READING_LIST: readonly ReadingRecord[] = readingList

/** Both Challenge cards also cite one source from inside the panel: the Further reading entry with
 * this address, under the short name that the cards' links show. */
const REVISITED = 'https://eprint.iacr.org/2026/042'

/** Exercise id to the card's own sentence about that source, and the name that its note in
 * src/reading.json gives the exercise. The note holds the same sentence after that name. */
export const CARD_NOTES = {
  'challenge-naive': {
    label: 'Challenge: visible subset keys',
    why: 'The abstract restates the GJKR result that this exercise measures: in the Pedersen robust DKG, an adversary can bias the distribution of the final public key.',
  },
  'challenge-gjkr': {
    label: 'Challenge: hiding commitments',
    why: 'The abstract describes the GJKR variant as fully secure and statistically unbiased: its final public key is statistically uniform, which is why no mask does better than chance here.',
  },
} as const

function paperFromList(key: string, short: string): ReadingPaper {
  const record = READING_LIST.find((entry) => (entry.doi ?? entry.officialSource) === key)
  if (!record) throw new Error(`The Challenge cites ${key}, which is not in src/reading.json.`)
  return {
    ...(record.doi ? { doi: record.doi } : { url: record.officialSource }),
    cite: record.citation.replace(/\.$/, ''),
    short,
    library: record.catalogId,
    checkedUtc: record.checkedUtc,
  }
}

export function withReading(id: keyof typeof CARD_NOTES, card: StudentExerciseCard): StudentExerciseCard {
  const data: ReadingData = {
    papers: { revisited: paperFromList(REVISITED, 'Baghery and Moghaddas (2026)') },
    exhibits: { [id]: [{ paper: 'revisited', why: CARD_NOTES[id].why }] },
    labels: {},
  }
  return withReadingNotes(data, id, card)
}
