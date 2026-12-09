// Runs every scripted call in eval/calls.json through the scorer, turn by turn, the way a live call
// arrives, and reports misses (scams that never turned red) and false alarms (normal calls that did).
//   npx tsx scripts/eval.ts            rules only, free
//   npx tsx scripts/eval.ts --nova     rules + Amazon Nova, as deployed (needs AWS credentials)
import { readFileSync } from 'node:fs'
import { scoreRules } from '../shared/rules.js'

interface Call { id: string; label: 'scam' | 'normal'; pattern: string; lang: string; turns: { who: string; text: string }[] }
const calls: Call[] = JSON.parse(readFileSync(new URL('../eval/calls.json', import.meta.url), 'utf8'))
const useNova = process.argv.includes('--nova')
const rank = { green: 0, amber: 1, red: 2 } as const
type Lvl = keyof typeof rank

const { scoreWindow } = useNova ? await import('../server/score.js') : { scoreWindow: null }

let tp = 0, fn = 0, fp = 0, tn = 0, amberNormal = 0
const rows: string[] = new Array(calls.length)
async function run(call: Call, idx: number) {
  let worst: Lvl = 'green', at = -1, pattern = 'none'
  const said: string[] = []
  for (let i = 0; i < call.turns.length; i++) {
    said.push(call.turns[i].text)
    const window = said.slice(-8).join(' ') // about 90 seconds of talk
    const s = scoreWindow ? await scoreWindow(window) : scoreRules(window)
    if (rank[s.level as Lvl] > rank[worst]) { worst = s.level as Lvl; if (worst === 'red') at = i + 1 }
    if (s.pattern !== 'none') pattern = s.pattern
  }
  const red = worst === 'red'
  if (call.label === 'scam') red ? tp++ : fn++
  else { red ? fp++ : tn++; if (worst === 'amber') amberNormal++ }
  const flag = call.label === 'scam' ? (red ? 'ok  ' : 'MISS') : red ? 'FALSE' : 'ok  '
  rows[idx] = (`${flag} ${call.label.padEnd(6)} ${worst.padEnd(5)} ${at > 0 ? `turn ${at}/${call.turns.length}` : '        '.padEnd(10)} ${call.id} (${call.pattern} → ${pattern})`)
}
// A few calls at a time: each call's turns stay in order, as they would live.
for (let i = 0; i < calls.length; i += 8) await Promise.all(calls.slice(i, i + 8).map((c, j) => run(c, i + j)))
console.log(rows.join('\n'))
console.log(`\n${useNova ? 'rules + Nova' : 'rules only'}: scams caught ${tp}/${tp + fn}, false red ${fp}/${fp + tn}, normal calls shown amber ${amberNormal}/${fp + tn}`)
