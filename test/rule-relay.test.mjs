import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import http from 'node:http'
import dns from 'node:dns'
import net from 'node:net'
import { harness } from './helpers/host.mjs'
import { transport } from './helpers/host-dependencies.mjs'

const auth = (username, password) => 'Basic ' + Buffer.from(username + ':' + password).toString('base64')
const relay = () => new URL(transport.installs.at(-1).HTTP_PROXY)
const options = (url, path, authenticated) => ({
  host: url.hostname, port: url.port, path, agent: false, signal: AbortSignal.timeout(3500),
  headers: authenticated ? { 'proxy-authorization': auth(url.username, url.password) } : {},
})

async function request(url, path, authenticated = true) {
  const req = http.request({ ...options(url, path, authenticated), method: 'POST' })
  req.end('payload')
  const [response] = await once(req, 'response')
  let body = ''
  for await (const chunk of response) body += chunk
  return [response.statusCode, body]
}

async function tunnel(url, target, authenticated = true) {
  const req = http.request({ ...options(url, target, authenticated), method: 'CONNECT' })
  req.end()
  const [res, socket, head] = await once(req, 'connect')
  try {
    if (res.statusCode !== 200) return res.statusCode
    socket.setTimeout(2000, () => socket.destroy(Error('tunnel timed out')))
    socket.write('hello')
    return head.toString() + (await once(socket, 'data'))[0].toString()
  } finally { socket.destroy() }
}

async function fixture(t) {
  // Only DNS is substituted. Both the origin and upstream are real local listeners.
  const lookup = dns.lookup
  t.mock.method(dns, 'lookup', (host, ...args) => lookup(host.endsWith('.test') ? '127.0.0.1' : host, ...args))
  const calls = []
  const upstream = http.createServer((req, res) => {
    calls.push([req.url, req.headers['proxy-authorization']])
    res.end('proxy')
  })
  upstream.on('connect', (req, socket) => {
    calls.push([req.url, req.headers['proxy-authorization']])
    socket.write('HTTP/1.1 200 OK\r\n\r\n')
    socket.once('data', data => socket.end('proxy:' + data))
  })
  const origin = http.createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    res.end([req.method, req.url, body, req.headers['proxy-authorization'] || 'clean'].join('|'))
  })
  const echo = net.createServer(socket => socket.once('data', data => socket.end('direct:' + data)))
  for (const server of [upstream, origin, echo]) {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => { server.close() })
  }
  const h = harness(t, { enabled: false, noProxy: 'skip.cdn.test' })
  await h.start()
  const customUrl = 'http://alice:up%40stream@127.0.0.1:' + upstream.address().port
  const res = await h.request('POST', '/config', {}, {
    enabled: true, mode: 'rules', ruleSource: 'custom', customUrl, proxyRules: '*.cdn.test,only.test:443',
  })
  assert.equal(res.status, 200, res.body)
  const { status, config } = JSON.parse(res.body)
  assert.equal(status.active, true)
  assert.equal(status.source, 'custom')
  assert.equal(config.proxyRules, '*.cdn.test,only.test:443')
  assert.doesNotMatch(JSON.stringify(status) + h.sections[0].text(), /up%40stream/)
  assert.match(h.sections[0].text(), /direct by default/i)
  assert.equal(relay().hostname, '127.0.0.1')
  assert.notEqual(relay().port, String(upstream.address().port))
  return { h, calls, upstream, originPort: origin.address().port, echoPort: echo.address().port }
}

test('同一规则代理并发处理 HTTP、CONNECT，转发认证只发给上游，直连请求保留路径和请求体', async t => {
  const { calls, originPort, echoPort } = await fixture(t)
  const local = relay()
  const direct = host => 'http://' + host + ':' + originPort + '/a%20b?q=test'
  const results = await Promise.all([
    request(local, 'http://img.cdn.test/asset'),
    request(local, direct('outside.test')),
    request(local, direct('skip.cdn.test')),
    tunnel(local, 'only.test:443'),
    tunnel(local, 'only.test:' + echoPort),
  ])
  const expected = [200, 'POST|/a%20b?q=test|payload|clean']
  assert.deepEqual(results, [[200, 'proxy'], expected, expected, 'proxy:hello', 'direct:hello'])
  const token = auth('alice', 'up@stream')
  assert.deepEqual(calls.sort(), [['http://img.cdn.test/asset', token], ['only.test:443', token]])
})

test('本地转发端口拒绝未认证的 HTTP 与 CONNECT，拒绝非法目标', async t => {
  const { calls } = await fixture(t)
  assert.equal((await request(relay(), 'http://img.cdn.test/', false))[0], 407)
  assert.equal(await tunnel(relay(), 'only.test:443', false), 407)
  assert.equal((await request(relay(), '/admin'))[0], 400)
  assert.equal(await tunnel(relay(), 'foo@only.test:443'), 400)
  assert.deepEqual(calls, [])
})

test('仅修改清单也要生效，读取状态不重装，停用及安装失败后不保留旧监听', async t => {
  const { h, calls, originPort } = await fixture(t)
  const old = relay()
  const target = 'http://img.cdn.test:' + originPort + '/path'
  await h.tools.get('proxy_status').execute({})
  assert.equal(transport.installs.length, 1)
  const next = await h.tools.get('proxy_config').execute({ proxyRules: '' })
  assert.equal(next.proxyRules, '')
  assert.deepEqual(await request(relay(), target), [200, 'POST|/path|payload|clean'])
  assert.deepEqual(calls, [])
  await assert.rejects(request(old, target), /ECONNREFUSED|ECONNRESET/)
  const active = relay()
  await h.tools.get('proxy_set').execute({ enabled: false })
  await assert.rejects(request(active, target), /ECONNREFUSED|ECONNRESET/)
  transport.failNext = true
  const bad = await h.tools.get('proxy_set').execute({ enabled: true })
  assert.equal(bad.reason, 'install-failed')
  await assert.rejects(request(relay(), target), /ECONNREFUSED|ECONNRESET/)
})

test('清单内上游失败不改走直连', async t => {
  const { upstream, originPort, echoPort } = await fixture(t)
  await new Promise(resolve => upstream.close(resolve))
  assert.equal((await request(relay(), 'http://img.cdn.test:' + originPort + '/x'))[0], 502)
  assert.equal(await tunnel(relay(), 'img.cdn.test:' + echoPort), 502)
})

test('面板和工具拒绝错误名单或来源，保留原有配置', async t => {
  const h = harness(t, { enabled: false })
  await h.start()
  for (const patch of [{ proxyRules: 'good.test\n*' }, { ruleSource: 'none' }, { proxyRules: ['bad'] },
    { mode: 'rules', ruleSource: 'custom', customUrl: '' }]) {
    assert.equal((await h.request('POST', '/config', {}, patch)).status, 400)
    await assert.rejects(h.tools.get('proxy_config').execute(patch))
  }
  assert.deepEqual(h.writes, [])
})

test('跟随系统时保留分协议上游及 Windows 例外', async t => {
  const h = harness(t, { mode: 'rules', ruleSource: 'system', proxyRules: '*.test', noProxy: '' })
  await h.start()
  const status = await h.tools.get('proxy_status').execute()
  assert.equal(status.source, 'system')
  assert.match(status.noProxy, /intranet\.example/)
  assert.equal(relay().hostname, '127.0.0.1')
})

test('代理密码包含无效转义时整笔拒绝，避免 CONNECT 期间报错导致进程退出', async t => {
  const h = harness(t, { enabled: false })
  await h.start()
  const body = { mode: 'rules', ruleSource: 'custom', customUrl: 'http://user:abc%@proxy.test:8080', proxyRules: 'foo.test' }
  assert.equal((await h.request('POST', '/config', {}, body)).status, 400)
  assert.deepEqual(h.writes, [])
})

test('HTTP 子进程也可能使用 CONNECT，按原始协议选择不同上游', async t => {
  const { resolveProxyState } = await import('../lib/proxy-core.js')
  const { startRuleRelay } = await import('../lib/rule-relay.js')
  async function proxy(label) {
    const server = http.createServer()
    server.on('connect', (req, socket) => {
      socket.write('HTTP/1.1 200 OK\r\n\r\n')
      socket.once('data', () => socket.end(label + ' ' + req.url))
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => { server.close() })
    return 'http://127.0.0.1:' + server.address().port
  }
  const plain = await proxy('http')
  const secure = await proxy('https')
  const state = resolveProxyState({ mode: 'rules', enabled: true, proxyRules: 'a.test' },
    { enabled: true, url: plain, http: plain, https: secure })
  const local = await startRuleRelay(state)
  t.after(() => local.close())
  assert.equal(await tunnel(new URL(local.url), 'a.test:8443'), 'http a.test:8443')
  assert.equal(await tunnel(new URL(local.https), 'a.test:8443'), 'https a.test:8443')
})

test('更改清单时保留已开始的下载，后续请求使用新策略', async t => {
  const { h, upstream, originPort } = await fixture(t)
  const url = 'http://img.cdn.test:' + originPort + '/file'
  upstream.removeAllListeners('request')
  let release
  const receiving = new Promise(resolve => {
    upstream.once('request', (_req, res) => {
      res.write('part-')
      release = () => res.end('two')
      resolve()
    })
  })
  const previous = request(relay(), url)
  previous.catch(() => {})
  await receiving
  await h.tools.get('proxy_config').execute({ proxyRules: '' })
  release()
  assert.deepEqual(await previous, [200, 'part-two'])
  assert.deepEqual(await request(relay(), url), [200, 'POST|/file|payload|clean'])
})

test('初始规则配置不可用时能读取状态，诊断不发送请求，修正后卸载关闭本地监听', async t => {
  const h = harness(t, { mode: 'rules', ruleSource: 'custom', customUrl: '', proxyRules: 'one.test' })
  await h.start()
  const read = await h.tools.get('proxy_config').execute({})
  assert.equal(read.active, false)
  assert.equal(read.reason, 'invalid-custom-url')
  const report = await h.tools.get('proxy_test').execute({ url: 'https://one.test' })
  assert.equal(report.route, 'unknown')
  assert.equal(report.probe.kind, 'unavailable')
  await h.tools.get('proxy_config').execute({ customUrl: '127.0.0.1:7890' })
  const address = relay()
  assert.equal(address.hostname, '127.0.0.1')
  while (h.effects.length) await h.effects.pop()?.()
  await assert.rejects(request(address, 'http://one.test/'), /ECONNREFUSED|ECONNRESET/)
})
