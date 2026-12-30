#!/usr/bin/env node
// Small node check for labelForPlace, extracted from the live HTML so the
// booking pages and this script cannot drift.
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

const cases = [
  ['V&A Waterfront', 'Cape Town, 8001, South Africa', ['establishment', 'point_of_interest'],
    'V&A Waterfront, Cape Town, 8001, South Africa'],
  ['Cape Town International Airport', 'Matroosfontein, Cape Town, 7490, South Africa',
    ['airport', 'establishment', 'point_of_interest'],
    'Cape Town International Airport, Matroosfontein, Cape Town, 7490, South Africa'],
  ['12 Main Road', '12 Main Road, Cape Town, 8001, South Africa', ['street_address'],
    '12 Main Road, Cape Town, 8001, South Africa'],
]

let failed = 0
for (const page of ['book.html', 'index.html']) {
  const labelForPlace = loadLabelForPlace(page)
  for (const [name, addr, types, want] of cases) {
    const got = labelForPlace(name, addr, types)
    if (got !== want) {
      failed++
      console.error(`FAIL ${page}: ${JSON.stringify({ name, addr, types, got, want })}`)
    }
  }
}

if (failed) {
  console.error(`${failed} check(s) failed`)
  process.exit(1)
}
console.log('labelForPlace checks passed for book.html and index.html')
