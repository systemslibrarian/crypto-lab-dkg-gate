import { describe, expect, it } from 'vitest'

import page from '../index.html?raw'
import readme from '../README.md?raw'
import { CARD_NOTES, READING_LIST, withReading } from './reading.ts'

/** The names the notes give to the parts of the page, and the element id of each part. */
const PARTS = {
  'Exhibit 1: synchronous ceremony': 'ceremony-h',
  'Exhibit 3: bias and hiding': 'bias-h',
  'Security-model boundaries': 'threat-h',
  'Challenge: visible subset keys': 'challenge',
  'Challenge: hiding commitments': 'challenge',
} as const

const section = page.slice(
  page.indexOf('<!-- BEGIN GENERATED FURTHER READING -->'),
  page.indexOf('<!-- END GENERATED FURTHER READING -->'),
)

describe('Further reading data', () => {
  it('pins five verified DOIs and four official ePrint records', () => {
    expect(READING_LIST.map((record) => record.doi ?? record.officialSource)).toEqual([
      '10.1109/sfcs.1987.4',
      '10.1007/3-540-46416-6_47',
      '10.1007/3-540-46766-1_9',
      '10.1007/s00145-006-0347-3',
      'https://eprint.iacr.org/2026/042',
      'https://eprint.iacr.org/2012/377',
      '10.1007/978-3-540-30598-9_19',
      'https://eprint.iacr.org/2026/2534',
      'https://eprint.iacr.org/2025/1946',
    ])
  })

  it('names real exhibit ids, keeps notes fraction-free and renders matching DOI text', () => {
    for (const id of Object.values(PARTS)) expect(page).toContain(`id="${id}"`)
    expect(section).toContain('>Further reading</h2>')
    for (const record of READING_LIST) {
      const names = record.label.split(', ')
      for (const name of names) {
        expect(Object.keys(PARTS), name).toContain(name)
        expect(record.note).toContain(`${name}: `)
      }
      expect(record.note).not.toMatch(/\b\d+\.\d+\b/)
      if (record.doi) {
        expect(section).toContain(`href="https://doi.org/${record.doi}"`)
        expect(section).toContain(`>doi:${record.doi}</a>`)
      } else {
        expect(section).toContain(`href="${record.officialSource}"`)
        expect(section).toContain('>Official source (no DOI)</a>')
      }
    }
  })

  it('keeps the README source list rendered from the same data', () => {
    for (const record of READING_LIST) {
      const link = record.doi
        ? `[doi:${record.doi}](https://doi.org/${record.doi})`
        : `[Official source (no DOI)](${record.officialSource})`
      expect(readme).toContain(`- **${record.label}.** ${record.citation} ${link}. ${record.note}`)
    }
  })

  it('gives each Challenge card its own sentence from the same source and note', () => {
    const source = READING_LIST.find((record) => record.officialSource === 'https://eprint.iacr.org/2026/042')
    for (const id of Object.keys(CARD_NOTES) as (keyof typeof CARD_NOTES)[]) {
      const { label, why } = CARD_NOTES[id]
      expect(source!.note).toContain(`${label}: ${why}`)
      const card = withReading(id, { construction: '', game: '', budget: '', predict: '' })
      expect(card.notes).toEqual([
        `Read: Karim Baghery and Hossein Moghaddas, “Fully Secure DKG Protocols for Discrete Logarithm Revisited,” IACR Cryptology ePrint Archive, Report 2026/042, 2026. ${why}`,
      ])
      expect(card.links).toEqual([
        {
          href: 'https://eprint.iacr.org/2026/042',
          label: 'Baghery and Moghaddas (2026), official source (no DOI)',
        },
      ])
    }
  })
})
