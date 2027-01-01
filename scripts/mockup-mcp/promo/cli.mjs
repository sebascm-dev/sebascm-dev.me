// El promo sin agente: node promo/cli.mjs <dueño/repositorio> [mira|voz|rueda|cuadros|monta|sonido|todo] [segundos…]
import { Demo } from '../sandbox/demo.mjs'
import { closeChrome } from '../sandbox/stage.mjs'
import { PromoStudio } from './index.mjs'

const [repository, until = 'todo', ...rest] = process.argv.slice(2)
if (!repository) throw Error('Indica dueño/repositorio')
const say = (x) => console.log(new Date().toLocaleTimeString('es-ES'), typeof x === 'string' ? x : JSON.stringify(x, null, 1))
const studio = new PromoStudio(repository, undefined, say), demo = new Demo(repository), all = until === 'todo'
try {
  if (['mira', 'rueda'].includes(until) || all) await demo.start()
  if (until === 'mira') for (const device of ['móvil', 'ordenador']) say(await studio.scout(demo, { device }))
  if (until === 'voz' || all) say(await studio.narrate())
  if (until === 'rueda' || all) say(await studio.record(demo))
  if (until === 'cuadros' || all) say(await studio.stills(rest.length ? rest.map(Number) : undefined))
  if (until === 'monta' || all) say(await studio.render())
  if (until === 'sonido') say(await studio.remix())
} finally {
  await demo.close()
  await closeChrome()
}
process.exit()
