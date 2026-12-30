// El mismo vídeo sin agente: node film/cli.mjs <dueño/repositorio> [voz|graba|cuadros|video] [escenas]
import { workFolder, Demo } from '../sandbox/demo.mjs'
import { closeChrome } from '../sandbox/stage.mjs'
import { Studio } from './index.mjs'

const [repository, until = 'video', only] = process.argv.slice(2)
if (!repository) throw Error('Indica dueño/repositorio')
const demo = new Demo(repository)
const say = (text) => console.log(new Date().toLocaleTimeString('es-ES'), text)
const studio = new Studio(repository, workFolder(repository), say)
try {
  say(await studio.narrate())
  if (until === 'voz') process.exit()
  if (until === 'graba' || until === 'video') {
    await demo.start()
    say(await studio.record(demo, only?.split(',').map(Number)))
  }
  if (until === 'graba' || until === 'cuadros') say(await studio.stills())
  if (until === 'video' || until === 'monta') say(await studio.render())
} finally {
  await demo.close()
  await closeChrome()
}
process.exit()
