// Se carga antes que la app clonada (NODE_OPTIONS=--import). La deja sin internet: solo puede hablar con este
// ordenador, y las llamadas a servicios externos las contesta el archivo mocks.mjs de la receta.
import net from 'node:net'
import { appendFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'

const local = (host) => !host || /^(localhost|127(\.\d+){3}|::1|\[::1\]|0\.0\.0\.0)$/i.test(host)
const note = (host) => {
  if (process.env.DEMO_BLOCKED) appendFileSync(process.env.DEMO_BLOCKED, host + '\n')
}

const connect = net.Socket.prototype.connect
net.Socket.prototype.connect = function (...args) {
  // net.connect() ya llega con los argumentos normalizados dentro de un array.
  const first = Array.isArray(args[0]) ? args[0][0] : args[0]
  const host = first && typeof first === 'object' ? (first.path ? '' : first.host) : typeof args[1] === 'string' ? args[1] : ''
  if (local(host)) return connect.apply(this, args)
  note(host)
  process.nextTick(() => this.destroy(Error('Demo sin internet: ' + host)))
  return this
}
syncBuiltinESMExports()

const mocks = process.env.DEMO_MOCKS ? (await import(process.env.DEMO_MOCKS)).default : undefined
const realFetch = globalThis.fetch
globalThis.fetch = async function (input, init) {
  const request = new Request(input, init)
  const { hostname } = new URL(request.url)
  if (local(hostname)) return realFetch(input, init)
  const answer = await mocks?.(request)
  if (answer) return answer
  note(hostname)
  throw TypeError('Demo sin internet: ' + hostname)
}
