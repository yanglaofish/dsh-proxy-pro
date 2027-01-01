import { registerHooks } from 'node:module'
import { resetTransport } from './host-dependencies.mjs'

// 仅替换外部服务边界，不复制或改写插件实现。
const dependencies = new URL('./host-dependencies.mjs', import.meta.url).href
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (['@deepseek-ai/schemastery', '@deepseek-ai/dsh-tools',
      '@deepseek-ai/dsh-http-proxy', 'node:child_process'].includes(specifier)) {
      return { url: dependencies, shortCircuit: true }
    }
    return next(specifier, context)
  },
})
let apply
try { ({ apply } = await import('../../lib/index.js')) } finally { hooks.deregister() }

export function harness(t, overrides = {}, authority = '127.0.0.1:3080') {
  resetTransport()
  const config = { enabled: true, mode: 'custom', customUrl: 'http://user:test-password@proxy.example:8080',
    noProxy: 'localhost,*.intranet.example', systemPollMs: 0, ...overrides }
  const tools = new Map(), sections = [], effects = [], routes = [], writes = []
  const settings = { update: async (_id, patch) => { writes.push(patch); Object.assign(config, patch) } }
  const webServer = { register: (route) => { routes.push(route); return () => {} } }
  const services = { settings, webServer, connection: {
    admit({ headers }) {
      if (!authority.startsWith('127.0.0.1:') || (headers.origin && headers.origin !== 'http://' + authority)) return { rejection: 403 }
      return { peer: { principal: { kind: 'owner' }, signal: new AbortController().signal } }
    },
  } }
  const ctx = {
    fiber: { entry: { options: { id: 'dsh-proxy-pro' } } },
    get: (name) => services[name],
    on() {}, emit() {}, logger: { warn() {}, info() {} },
    effect: (setup) => { effects.push(setup()) },
    tools: { register: (tool) => { tools.set(tool.name, tool) } },
    systemPrompt: { section: (section) => { sections.push(section) } },
  }
  t.after(async () => { for (const cleanup of effects.reverse()) await cleanup?.() })
  async function request(method, path, headers = {}, body = {}, peer) {
    const req = { method, url: `/dsh-proxy-pro/api${path}`, headers: { host: authority, ...headers },
      async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(body)) } }
    const response = { status: 0, body: '', writeHead(code) { this.status = code }, end(text) { this.body = text } }
    await routes[0].handler(req, response, peer)
    return response
  }
  return { effects, config, tools, sections, writes, services, request, start: () => apply(ctx, config) }
}
