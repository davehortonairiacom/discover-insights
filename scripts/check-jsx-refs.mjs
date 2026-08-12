// Catch JSX components that are used but never imported or defined.
//
// Rollup treats an unknown JSX identifier as a global reference, so `npm run
// build` passes happily and the page throws at render — twice in this repo it
// produced a completely blank screen with no console error, which is expensive to
// diagnose. This is a cheap, exact guard: run it in CI.
//
//   node scripts/check-jsx-refs.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f)
  return statSync(p).isDirectory() ? walk(p) : [p]
}).filter((p) => /\.jsx?$/.test(p))

const HTML_OR_BUILTIN = /^[a-z]/           // <div>, <span> …
let bad = 0

for (const file of walk('src')) {
  const src = readFileSync(file, 'utf8')
  const used = new Set([...src.matchAll(/<([A-Z][A-Za-z0-9_]*)/g)].map((m) => m[1]))
  if (!used.size) continue

  const declared = new Set()
  // Every identifier mentioned anywhere in an import statement counts as
  // declared. Deliberately crude: for "did you import this component at all"
  // an over-broad reading of the import is the safe direction to err in — the
  // alternative is a false positive on every default or aliased import.
  for (const m of src.matchAll(/^\s*import\b[\s\S]*?from\s*['"][^'"]+['"]/gm)) {
    for (const id of m[0].matchAll(/[A-Za-z_$][\w$]*/g)) declared.add(id[0])
  }
  // local declarations
  for (const m of src.matchAll(/(?:function|const|let|class)\s+([A-Z][A-Za-z0-9_]*)/g)) declared.add(m[1])
  // React.Fragment shorthand and member expressions are fine
  const missing = [...used].filter((n) => !HTML_OR_BUILTIN.test(n) && !declared.has(n) && !src.includes(`${n}.`))

  if (missing.length) {
    bad += missing.length
    console.error(`${file}: used in JSX but never imported or defined -> ${missing.join(', ')}`)
  }
}

if (bad) {
  console.error(`\n${bad} unresolved JSX component reference(s). These build fine and blank the page at render.`)
  process.exit(1)
}
console.log('JSX component references: all resolved')
