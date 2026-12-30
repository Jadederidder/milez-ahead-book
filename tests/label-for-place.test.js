import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function loadLabelForPlace(file) {
  const src = readFileSync(join(root, file), 'utf8')
  const named = src.match(/const NAMED_PLACE_TYPES\s*=\s*\[[^\]]+\]/)
  const fn = src.match(/function labelForPlace\s*\([^)]*\)\s*\{[\s\S]*?\n\s*\}/)
  if (!named || !fn) throw new Error(`labelForPlace not found in ${file}`)
  return new Function(`${named[0]};\n${fn[0]};\nreturn labelForPlace;`)()
}

const pages = ['book.html', 'index.html']

for (const page of pages) {
  describe(`labelForPlace in ${page}`, () => {
    const labelForPlace = loadLabelForPlace(page)

    it('prepends V&A Waterfront and keeps the ampersand', () => {
      expect(labelForPlace('V&A Waterfront', 'Cape Town, 8001, South Africa', ['establishment', 'point_of_interest']))
        .toBe('V&A Waterfront, Cape Town, 8001, South Africa')
    })

    it('prepends Cape Town International Airport to the suburb address', () => {
      expect(labelForPlace(
        'Cape Town International Airport',
        'Matroosfontein, Cape Town, 7490, South Africa',
        ['airport', 'establishment', 'point_of_interest'],
      )).toBe('Cape Town International Airport, Matroosfontein, Cape Town, 7490, South Africa')
    })

    it('does not duplicate a plain street address', () => {
      expect(labelForPlace(
        '12 Main Road',
        '12 Main Road, Cape Town, 8001, South Africa',
        ['street_address'],
      )).toBe('12 Main Road, Cape Town, 8001, South Africa')
    })

    it('does not duplicate a name already present in the address', () => {
      expect(labelForPlace(
        'V&A Waterfront',
        'V&A Waterfront, Cape Town, 8001, South Africa',
        ['establishment'],
      )).toBe('V&A Waterfront, Cape Town, 8001, South Africa')
    })
  })
}
