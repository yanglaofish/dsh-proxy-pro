// Run with node --test scripts/verify-browser-locale.mjs. See README-en.md.
// React, both browser bundles and the plugin HTTP handler run unchanged.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire, registerHooks } from 'node:module'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { harness } from '../test/helpers/host.mjs'
import { probes } from '../test/helpers/probe-transport.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const runtime = resolve(process.env.DSH_UI_RUNTIME || join(root, '.test-runtime'))
const ui = createRequire(join(runtime, 'package.json'))
const localeFile = process.env.DSH_LOCALE_MODULE || ui.resolve('@deepseek-ai/dsh-client-locale/client')
const { chromium } = ui('playwright')
const network = new URL('../test/helpers/probe-transport.mjs', import.meta.url).href

test('live DSH locale changes preserve pending edits, saved credentials, routes and diagnostic results', async t => {
  const hooks = registerHooks({ resolve(specifier, context, next) {
    return specifier === 'undici' ? { url: network, shortCircuit: true } : next(specifier, context)
  } })
  t.after(() => hooks.deregister())
  const host = harness(t)
  await host.start()
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 320, height: 820 } })
  const errors = [], calls = []
  let holdConfig
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(4500)
  await page.setContent('<style>body{margin:32px;font:14px system-ui}</style><header></header><main></main>')
  await page.exposeFunction('request', async (url, options) => {
    calls.push(url)
    if (!options?.method && url.endsWith('/config')) await holdConfig?.promise
    const response = await host.request(options?.method ?? 'GET',
      url.replace('/dsh-proxy-pro/api', ''), {}, JSON.parse(options?.body || '{}'))
    return { status: response.status, body: response.body }
  })
  await page.evaluate(() => {
    window.fetch = async (url, options) => {
      const { body, status } = await window.request(url, options)
      return new Response(body, { status })
    }
    window.__ModuleLoader__ = { load(bundle) {
      const exports = bundle.factory(name => name === 'react' ? window.React : {})
      if (exports.LocaleRuntime) window.LocaleRuntime = exports.LocaleRuntime
      else window.plugin = exports
    } }
  })
  for (const path of [join(ui.resolve('react/package.json'), '../umd/react.production.min.js'),
    join(ui.resolve('react-dom/package.json'), '../umd/react-dom.production.min.js'),
    localeFile, join(root, 'lib/client.js')]) {
    await page.addScriptTag({ path })
  }
  await page.evaluate(() => {
    const locale = window.locale = new window.LocaleRuntime({ emit() {} })
    locale.addLanguage({ id: 'fr', label: 'Français', fallback: 'en' })
    locale.setLocale('zh')
    const cleanup = []
    let generation = { id: 1 }
    const listeners = new Set()
    window.reconnect = () => {
      generation = { id: generation.id + 1 }
      listeners.forEach(fn => fn())
    }
    window.dispose = () => cleanup.reverse().forEach(fn => fn?.())
    window.start = () => window.plugin.apply({
      connection: { generation: {
        getSnapshot: () => generation,
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
      } },
      locale, effect: setup => cleanup.push(setup()),
      slots: {
        inject: (_, setup) => setup(),
        register({ name, label }, component) {
          const section = name === 'settings.section'
          if (section) window.sectionLabel = () => typeof label === 'function' ? label() : label
          const container = document.querySelector(section ? 'main' : 'header')
          let root
          const mount = () => {
            root = window.ReactDOM.createRoot(container)
            window.ReactDOM.flushSync(() => root.render(window.React.createElement(component)))
          }
          if (section) {
            window.leave = () => root.unmount()
            window.enter = mount
          }
          mount()
          cleanup.push(() => root.unmount())
        },
      },
    })
    window.start()
  })
  const byId = id => page.locator('#dsxprx-' + id)
  const input = byId('url'), rules = byId('rules'), bypass = byId('noproxy'), target = byId('diagurl')
  const status = page.locator('.dsxprx-statusline').first()
  const header = page.locator('header button'), results = page.locator('.dsxprx-diagout')
  const action = name => page.getByRole('button', { name, exact: true }).click()
  const switchTo = async id => {
    await page.evaluate(id => window.ReactDOM.flushSync(() => window.locale.setLocale(id)), id)
    assert.equal(await page.evaluate(() => window.sectionLabel()), id === 'zh' ? '代理配置' : 'Proxy settings')
    assert.equal(await page.locator('.dsxprx-title').innerText(), id === 'zh' ? '代理配置' : 'Proxy settings')
  }
  // SettingsRoot renders only the active section. Visiting General unmounts
  // the proxy form before the locale changes, while the header stays mounted.
  const viaGeneral = async id => {
    await page.evaluate(id => {
      window.leave()
      window.locale.setLocale(id)
      window.enter()
    }, id)
    await page.locator('.dsxprx-title').waitFor()
    assert.equal(await page.locator('.dsxprx-title').innerText(), id === 'zh' ? '代理配置' : 'Proxy settings')
  }
  const fits = async () => assert.deepEqual(await page.evaluate(() =>
    [...document.querySelectorAll('main,main div,main label,main button,header,header button')]
      .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className)), [])
  const english = async () => {
    const visible = await page.locator('body').innerText()
    const labels = await page.locator('[title], [aria-label]').evaluateAll(nodes =>
      nodes.map(node => node.title + ' ' + node.getAttribute('aria-label')).join('\n'))
    assert.doesNotMatch(visible + labels, /\p{Script=Han}|\{\w+\}/u)
  }
  const mode = value => page.locator('label:has(input[value="' + value + '"])').click()
  await page.getByText(/代理生效中/).waitFor()
  assert.equal(await input.inputValue(), host.config.customUrl)
  assert.doesNotMatch(await status.innerText(), /test-password/)
  await mode('rules')
  await byId('source').selectOption('custom')
  const values = ['http://user:secret@proxy.test:8090', '*.cdn.test\napi.example.com:443',
    'localhost,skip.cdn.test', 'https://img.cdn.test/报告?q=中文']
  const fields = [input, rules, bypass, target]
  for (const [index, field] of fields.entries()) await field.fill(values[index])
  const before = calls.length
  await switchTo('en')
  assert.match(await header.innerText(), /Proxy.*Custom/)
  assert.match(await header.getAttribute('title'), /turn off/i)
  assert.equal(await page.getByRole('checkbox').getAttribute('aria-label'), 'Enable proxy')
  await english()
  await fits()
  await switchTo('zh')
  assert.match(await header.innerText(), /代理.*自定义/)
  await fits()
  await switchTo('fr')
  await english()
  assert.deepEqual(await Promise.all(fields.map(field => field.inputValue())), values)
  assert.equal(await target.evaluate(node => node === document.activeElement), true)
  assert.equal(calls.length, before)
  assert.equal(host.writes.length, 0)
  await viaGeneral('en')
  assert.equal(await target.inputValue(), values[3])
  assert.deepEqual(await Promise.all(fields.map(field => field.inputValue())), values)
  assert.equal(host.writes.length, 0)
  await rules.fill('*.cdn.test\nhttps://bad.test/')
  await action('Apply')
  await page.locator('[data-proxy-error]').waitFor()
  await english()
  assert.match(await page.locator('[data-proxy-error]').innerText(), /2/)
  await viaGeneral('zh')
  assert.match(await page.locator('[data-proxy-error]').innerText(), /第 2 项/)
  assert.equal(host.writes.length, 0)
  await rules.fill(values[1])
  const update = host.services.settings.update
  const failure = Promise.withResolvers()
  host.services.settings.update = async () => {
    await failure.promise
    throw new Error('stale server message')
  }
  await action('应用配置')
  await viaGeneral('en')
  await bypass.fill('later.example')
  failure.resolve()
  const alert = page.getByRole('alert')
  await alert.waitFor()
  assert.match(await alert.innerText(), /try again/i)
  assert.doesNotMatch(await header.getAttribute('title'), /stale server message/)
  await viaGeneral('zh')
  assert.match(await alert.innerText(), /请重试/)
  assert.equal(await bypass.inputValue(), 'later.example')
  await bypass.fill(values[2])
  const pauseSave = Promise.withResolvers()
  host.services.settings.update = async (...args) => {
    await pauseSave.promise
    await update(...args)
  }
  await action('应用配置')
  await viaGeneral('en')
  assert.match(await status.innerText(), /Applying/)
  assert.equal(await input.inputValue(), values[0])
  await bypass.fill('edited.example')
  await viaGeneral('zh')
  pauseSave.resolve()
  await page.getByText(/规则已生效/).waitFor()
  assert.equal(await bypass.inputValue(), 'edited.example')
  await action('还原')
  assert.deepEqual(host.writes, [{ mode: 'rules', ruleSource: 'custom', customUrl: values[0],
    proxyRules: values[1], noProxy: values[2] }])
  Object.assign(probes, { proxy: new Error('fetch failed', { cause: { code: 'ENOTFOUND' } }), calls: [] })
  await action('测试路由')
  await results.waitFor()
  await viaGeneral('en')
  await english()
  assert.match(await results.innerText(), /\*\.cdn\.test.*ENOTFOUND.*upstream/is)
  assert.deepEqual(probes.calls.map(call => call.channel), ['proxy'])
  assert.equal(await target.inputValue(), values[3])
  assert.equal(await input.inputValue(), values[0])
  assert.doesNotMatch(await page.locator('body').innerText(), /secret|test-password/)
  await target.fill('https://skip.cdn.test/path')
  Object.assign(probes, { direct: 404, calls: [] })
  await action('Test route')
  await results.waitFor()
  assert.match(await results.innerText(), /Bypass list.*HEAD.*GET.*404.*endpoint/is)
  assert.deepEqual(probes.calls.map(call => call.channel), ['direct', 'direct'])
  await target.fill(values[3])
  await mode('custom')
  await action('Apply')
  await results.waitFor({ state: 'hidden' })
  Object.assign(probes, { proxy: 407, direct: 200, calls: [] })
  await action('Test route')
  await results.waitFor()
  assert.match(await results.innerText(), /407.*authenticat.*NO_PROXY.*curl.*proxy.test:8090/is)
  assert.doesNotMatch(await results.innerText(), /secret/)
  await english()
  await switchTo('zh')
  assert.match(await results.innerText(), /407.*认证.*NO_PROXY/s)
  await switchTo('en')
  assert.equal(probes.calls.length, 2)
  Object.assign(probes, { proxy: 500, direct: new Error('fetch failed', { cause: { code: 'ECONNRESET' } }) })
  await action('Test route')
  await results.filter({ hasText: 'ECONNRESET' }).waitFor()
  assert.match(await results.innerText(), /log.*HEAD.*GET.*500/is)
  await english()
  await fits()
  const delayed = Promise.withResolvers()
  Object.assign(probes, { proxy: method => method === 'HEAD' ? { status: 405 } : delayed.promise,
    direct: 403, calls: [] })
  await action('Test route')
  await viaGeneral('zh')
  assert.equal(await page.getByRole('button', { name: '测试中…' }).isDisabled(), true)
  await page.evaluate(() => window.leave())
  delayed.resolve({ status: 200 })
  await page.evaluate(() => window.enter())
  await results.waitFor()
  assert.match(await results.innerText(), /只有走代理能通.*HEAD.*405.*GET.*200/s)
  await switchTo('en')
  assert.match(await results.innerText(), /Only the proxy works.*HEAD.*405.*GET.*200/s)
  assert.equal(probes.calls.length, 3)
  await english()
  await target.fill('not a URL')
  await action('Test route')
  await results.waitFor()
  await english()
  assert.match(await results.innerText(), /invalid URL/i)
  await mode('system')
  await action('Apply')
  await page.getByText(/Following the Windows proxy/).waitFor()
  assert.match(await header.innerText(), /Proxy.*System/)
  assert.match(await page.locator('main').innerText(), /ProxyOverride/)
  await header.click()
  await page.getByText('Proxy is off', { exact: true }).waitFor()
  await switchTo('zh')
  assert.equal(await header.getAttribute('aria-pressed'), 'false')
  assert.match(await header.innerText(), /代理.*关/)
  assert.equal(await target.inputValue(), 'not a URL')
  assert.deepEqual(host.writes.at(-1), { enabled: false })
  await mode('custom')
  await input.fill('http://sensitive@unsaved.test:1234')
  // A different saved profile snapshot supersedes the old draft.
  host.config.customUrl = 'http://changed.test:1234'
  await viaGeneral('en')
  assert.equal(await target.inputValue(), '')
  await mode('custom')
  assert.equal(await input.inputValue(), host.config.customUrl)
  await input.fill('http://sensitive@unsaved.test:1234')
  await target.fill('https://private.test/')
  // Never paint cached addresses while rechecking ownership on remount.
  holdConfig = Promise.withResolvers()
  const owner = host.services.connection
  host.services.connection = { admit: () => ({ rejection: 403 }) }
  await page.evaluate(() => { window.leave(); window.enter() })
  assert.equal(await input.count(), 0)
  assert.equal(await target.count(), 0)
  holdConfig.resolve()
  await page.getByText(/Sign in as the owner/).waitFor()
  host.services.connection = owner
  await viaGeneral('zh')
  assert.equal(await target.inputValue(), '')
  await mode('custom')
  assert.equal(await input.inputValue(), host.config.customUrl)
  await target.fill('https://private.test/')
  await page.evaluate(() => window.reconnect())
  await page.waitForFunction(() => document.getElementById('dsxprx-diagurl')?.value === '')
  await target.fill('https://private.test/')
  await page.evaluate(() => window.dispose())
  assert.equal(await page.evaluate(() => window.locale.bind('dsh-proxy-pro')('title')), 'title')
  await page.evaluate(() => window.start())
  assert.equal(await target.inputValue(), '')
  await page.evaluate(() => window.dispose())
  assert.deepEqual(errors, [])
})
