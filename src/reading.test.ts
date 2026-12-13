import { describe, expect, it } from 'vitest'

import readme from '../README.md?raw'
import { readingMarkdown } from 'crypto-lab-hidden-bit/experiments'
import { READING_DATA, readingSectionMarkup } from './reading.ts'

describe('Further reading data', () => {
  it('pins one Crossref DOI and four official ePrint records', () => {
    expect(Object.values(READING_DATA.papers).map((paper) => ('doi' in paper ? paper.doi : paper.url))).toEqual([
      'https://eprint.iacr.org/2026/042',
      'https://eprint.iacr.org/2012/377',
      '10.1007/978-3-540-30598-9_19',
      'https://eprint.iacr.org/2026/2534',
      'https://eprint.iacr.org/2025/1946',
    ])
  })

  it('names real exhibit ids, keeps notes fraction-free and renders matching DOI text', () => {
    const ids = new Set(['ceremony-h', 'bias-h', 'threat-h', 'challenge-naive', 'challenge-gjkr'])
    for (const [id, entries] of Object.entries(READING_DATA.exhibits)) {
      expect(ids.has(id), id).toBe(true)
      for (const entry of entries) expect(entry.why).not.toMatch(/\b\d+\.\d+\b/)
    }
    const markup = readingSectionMarkup()
    expect(markup).toContain('>Further reading</h2>')
    for (const paper of Object.values(READING_DATA.papers)) {
      if ('doi' in paper) {
        expect(markup).toContain(`href="https://doi.org/${paper.doi}"`)
        expect(markup).toContain(`>doi:${paper.doi}</a>`)
      } else {
        expect(markup).toContain(`href="${paper.url}"`)
        expect(markup).toContain('>Official source (no DOI)</a>')
      }
    }
  })

  it('keeps the README source list rendered from the same data', () => {
    expect(readme).toContain(readingMarkdown(READING_DATA).trim())
  })
})
