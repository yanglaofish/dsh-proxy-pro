import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  .replace('exports.apply = apply;', 'exports.apply = apply; exports.store = createProxyStore; exports.panel = ProxyManagerPanel;')
const initial = { enabled: false, mode: 'system', customUrl: '', noProxy: '' }
const reply = config => ({ ok: true, writable: true, config })
const tick = () => new Promise(resolve => setImmediate(resolve))

async function harness() {
  let store
  const requests = []
  const fetch = (url, options) => new Promise(resolve => requests.push({
    url, body: options?.body && JSON.parse(options.body),
    send: (data, status = 200) => resolve({ status, json: async () => data }),
  }))
  vm.runInNewContext(source, { console, fetch, AbortController, window: { __ModuleLoader__: { load(bundle) {
    store = bundle.factory(() => ({})).store()
  } } } })
  const initialLoad = store.refresh()
  requests.shift().send(reply(initial))
  await initialLoad
  return { store, requests }
}

test('后台写入时开关立即响应，串行写入，较早的结果不能覆盖最后一次点击', async () => {
  const { store, requests } = await harness()
  const on = store.setEnabled(true)
  assert.equal(store.getSnapshot().requested, true)
  assert.equal(store.getSnapshot().value.enabled, false)
  const off = store.setEnabled(false)
  assert.equal(store.getSnapshot().requested, false)
  assert.equal(store.getSnapshot().writable, true)
  await tick()
  assert.equal(requests.length, 1)
  assert.deepEqual(requests[0].body, { enabled: true })
  requests.shift().send(reply({ ...initial, enabled: true }))
  await on
  await tick()
  assert.equal(store.getSnapshot().requested, false)
  assert.deepEqual(requests[0].body, { enabled: false })
  requests.shift().send(reply(initial))
  await off
  assert.equal(store.getSnapshot().saving, false)
  assert.equal(store.getSnapshot().value.enabled, false)
})

test('模式、地址及直连名单只需一次提交，迟到的旧 GET 不回滚已保存内容', async () => {
  const { store, requests } = await harness()
  const old = store.refresh()
  const patch = { mode: 'custom', customUrl: 'http://example.test:8080', noProxy: 'localhost' }
  const applying = store.update(patch)
  await tick()
  assert.equal(requests.length, 2)
  assert.deepEqual(requests[1].body, patch)
  requests[1].send({ ...reply({ ...initial, ...patch }), status: { active: false, mode: 'custom' } })
  await applying
  requests[0].send(reply(initial))
  await old
  assert.equal(store.getSnapshot().value.mode, 'custom')
  assert.equal(store.getSnapshot().applied.mode, 'custom')
})

test('写入失败时恢复已确认状态并允许重试，不丢弃后续写入', async () => {
  const { store, requests } = await harness()
  const write = store.setEnabled(true)
  await tick()
  requests.shift().send({ ok: false, error: '保存失败' })
  await assert.rejects(write, /保存失败/)
  assert.equal(store.getSnapshot().requested, undefined)
  assert.equal(store.getSnapshot().value.enabled, false)
  assert.equal(store.getSnapshot().error, '保存失败')
  const retry = store.setEnabled(true)
  await tick()
  requests.shift().send(reply({ ...initial, enabled: true }))
  await retry
  assert.equal(store.getSnapshot().error, '')
  assert.equal(store.getSnapshot().value.enabled, true)
})

test('an unchanged refresh preserves a validation failure until the confirmed settings change', async () => {
  const { store, requests } = await harness()
  const write = store.update({ mode: 'rules', proxyRules: 'ok.test,bad/path' })
  await tick()
  requests.shift().send({ ok: false, error: '第 2 项无效', errorCode: 'invalidRule', errorIndex: 2 }, 400)
  await assert.rejects(write)
  const same = store.refresh()
  requests.shift().send(reply(initial))
  await same
  assert.equal(store.getSnapshot().errorCode, 'invalidRule')
  assert.equal(store.getSnapshot().errorIndex, 2)
  const changed = store.refresh()
  requests.shift().send(reply({ ...initial, noProxy: 'changed.test' }))
  await changed
  assert.equal(store.getSnapshot().error, '')
  assert.equal(store.getSnapshot().errorCode, undefined)
  assert.equal(store.getSnapshot().errorIndex, undefined)
})

test('loss of ownership scrubs settings and prevents already queued writes from crossing contexts', async () => {
  const { store, requests } = await harness()
  const first = store.setEnabled(true)
  const next = store.update({ customUrl: 'http://secret@private.test:8080' })
  await tick()
  requests.shift().send({}, 403)
  await assert.rejects(first)
  await tick()
  assert.equal(requests.length, 0)
  await assert.rejects(next)
  assert.equal(store.getSnapshot().value, undefined)
  assert.equal(store.getSnapshot().writable, false)
  assert.equal(store.getSnapshot().errorCode, 'ownerOnly')
})

test('a late probe result cannot replace the result of a new connection or survive plugin disposal', async () => {
  const { store, requests } = await harness()
  const url = 'https://private.test/'
  store.setTarget(url)
  const old = store.diagnose()
  const oldRequest = requests.shift()
  store.changeConnection(false)
  const reconnect = store.refresh()
  requests.shift().send(reply(initial))
  await reconnect
  assert.equal(store.getSnapshot().panel.diagUrl, '')
  store.setTarget(url)
  const current = store.diagnose()
  requests.shift().send({ ok: true, verdict: 'both-ok' })
  await current
  oldRequest.send({ ok: true, verdict: 'both-bad' })
  await old
  assert.equal(store.getSnapshot().panel.result.data.verdict, 'both-ok')
  const pending = store.setEnabled(true)
  await tick()
  store.dispose()
  requests.shift().send(reply({ ...initial, enabled: true }))
  await assert.rejects(pending)
  assert.equal(store.getSnapshot().value, undefined)
  assert.equal(store.getSnapshot().panel.diagUrl, '')
  assert.equal(store.getSnapshot().panel.result, null)
})

async function panelHarness() {
  let panel, cursor
  const cells = []
  const react = {
    createElement(type, props, ...children) { return { type, props, children } },
    useCallback: callback => callback,
    useEffect() {},
    useSyncExternalStore: (_, getSnapshot) => getSnapshot(),
    useState(value) {
      const index = cursor++
      if (!(index in cells)) cells[index] = value
      return [cells[index], next => { cells[index] = typeof next === 'function' ? next(cells[index]) : next }]
    },
  }
  vm.runInNewContext(source, { console, URL, window: { __ModuleLoader__: { load(bundle) {
    panel = bundle.factory(() => react).panel
  } } } })
  const { store, requests } = await harness()
  function get(match) {
    cursor = 0
    const find = node => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) return node.map(find).find(Boolean)
      return match(node) ? node.props : find(node.children)
    }
    return find(panel({ store }))
  }
  const address = () => get(n => n.props?.id === 'dsxprx-url')
  const apply = () => get(n => n.children?.includes('应用配置'))
  const select = value => get(n => n.props?.type === 'radio' && n.props.value === value).onChange()
  return { store, requests, get, address, apply, select }
}

test('模式和输入框只修改草稿，切换即时可见，点击应用才提交且保留提交期间的编辑', async () => {
  const { get, address, apply, select, requests } = await panelHarness()
  select('custom')
  assert.equal(apply().disabled, true)
  address().onChange({ target: { value: 'localhost:8888' } })
  address().onBlur?.()
  select('system')
  assert.equal(address(), undefined)
  select('custom')
  assert.equal(address().value, 'localhost:8888')
  await tick()
  assert.equal(requests.length, 0)
  apply().onClick()
  await tick()
  assert.deepEqual(requests[0].body, { mode: 'custom', customUrl: 'localhost:8888', noProxy: '' })
  assert.equal(address().disabled, false)
  address().onChange({ target: { value: 'localhost:9999' } })
  requests.shift().send(reply({ ...initial, mode: 'custom', customUrl: 'http://localhost:8888' }))
  await tick()
  assert.equal(address().value, 'localhost:9999')
  get(n => n.children?.includes('还原')).onClick()
  assert.equal(address().value, 'http://localhost:8888')
})

test('the header toggle keeps a draft unless the host reports an external change to saved settings', async () => {
  const { store, requests, select, address, apply } = await panelHarness()
  select('custom')
  address().onChange({ target: { value: 'http://draft.test:8080' } })
  const on = store.setEnabled(true)
  await tick()
  requests.shift().send(reply({ ...initial, enabled: true }))
  await on
  assert.equal(address().value, 'http://draft.test:8080')
  const off = store.setEnabled(false)
  await tick()
  requests.shift().send(reply({ ...initial, mode: 'custom', customUrl: 'http://new.test:8080' }))
  await off
  assert.equal(address().value, 'http://new.test:8080')
  assert.equal(apply().disabled, true)
})

test('Apply cannot queue an old address behind a toggle that reveals a newer host configuration', async () => {
  const { get, store, requests, address, apply } = await panelHarness()
  const saved = { ...initial, mode: 'custom', customUrl: 'http://old.test:8080' }
  const load = store.refresh()
  requests.shift().send(reply(saved))
  await load
  get(n => n.props?.id === 'dsxprx-noproxy').onChange({ target: { value: 'draft.test' } })
  const oldApply = apply()
  assert.equal(oldApply.disabled, false)
  const toggle = store.setEnabled(true)
  const duringToggle = apply()
  // Exercise the rendered handler and a click captured just before re-render.
  duringToggle.onClick()
  oldApply.onClick()
  await tick()
  assert.deepEqual(requests[0].body, { enabled: true })
  requests.shift().send(reply({ ...saved, enabled: true, customUrl: 'http://new.test:8080' }))
  await toggle
  oldApply.onClick()
  await tick()
  assert.equal(requests.length, 0)
  assert.equal(duringToggle.disabled, true)
  assert.equal(address().value, 'http://new.test:8080')
  assert.equal(apply().disabled, true)
})

test('a late save failure keeps a newer draft and a retry alert without stale field information', async () => {
  const { get, store, requests, address, apply, select } = await panelHarness()
  select('custom')
  address().onChange({ target: { value: 'old.test:8080' } })
  apply().onClick()
  await tick()
  address().onChange({ target: { value: 'new.test:8080' } })
  requests.shift().send({ ok: false, error: 'stale field', errorCode: 'invalidRule', errorIndex: 12 }, 503)
  await tick()
  assert.equal(address().value, 'new.test:8080')
  assert.equal(apply().disabled, false)
  assert.ok(get(n => n.props?.role === 'alert'))
  assert.equal(store.getSnapshot().errorCode, 'saveRetry')
  assert.equal(store.getSnapshot().errorIndex, undefined)
  assert.doesNotMatch(store.getSnapshot().error, /stale field/)
})

test('简单规则代理是独立的第三种模式，清单与上游保持草稿，应用时一起提交', async () => {
  const { get, address, apply, select, requests } = await panelHarness()
  const rules = () => get(n => n.props?.id === 'dsxprx-rules')
  const source = () => get(n => n.props?.id === 'dsxprx-source')
  assert.ok(get(n => n.props?.type === 'radio' && n.props.value === 'rules'))
  select('rules')
  assert.equal(source().value, 'system')
  assert.equal(address(), undefined)
  source().onChange({ target: { value: 'custom' } })
  assert.equal(apply().disabled, true)
  address().onChange({ target: { value: 'localhost:8181' } })
  const list = 'api.example.com\n*.cdn.test'
  rules().onChange({ target: { value: list } })
  select('system')
  assert.equal(rules(), undefined)
  select('rules')
  assert.equal(rules().value, list)
  await tick()
  assert.equal(requests.length, 0)
  apply().onClick()
  await tick()
  const patch = { mode: 'rules', ruleSource: 'custom', proxyRules: list, noProxy: '', customUrl: 'localhost:8181' }
  assert.deepEqual(requests[0].body, patch)
  requests.shift().send(reply({ ...initial, ...patch }))
  await tick()
  assert.equal(apply().disabled, true)
  rules().onChange({ target: { value: '' } })
  assert.equal(apply().disabled, false)
  get(n => n.children?.includes('还原')).onClick()
  assert.equal(rules().value, list)
})
