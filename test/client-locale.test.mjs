import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'

const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
const readPlugin = createRequire(import.meta.url)

function plugin() {
  let ui
  vm.runInNewContext(client, { AbortController, window: { __ModuleLoader__: {
    load(bundle) { ui = bundle.factory(() => ({})) },
  } } })
  return ui
}

test('DSH can resolve both descriptions and their packaged detail documents', () => {
  const { name, files } = readPlugin('../package.json')
  for (const [language, pattern, file] of [['zh', /代理/, 'README.md'], ['en', /proxy/i, 'README-en.md']]) {
    const path = name + '/locale/' + language + '.json'
    assert.doesNotThrow(() => readPlugin.resolve(path), 'locale metadata must be exported')
    const { meta } = readPlugin(path)
    assert.match(meta.title, /Proxy Pro/i)
    assert.match(meta.description, pattern)
    assert.equal(meta.detail, file)
    assert.ok(files.includes(file))
    assert.match(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), pattern)
  }
})

test('all registered translations and placeholders match, and labels read the current locale per context', () => {
  const ui = plugin()
  function context() {
    let active = 'zh', dictionaries
    const entries = new Map(), cleanup = []
    const ctx = {
      locale: {
        register(ns, texts) {
          dictionaries = { ns, texts }
          return () => { dictionaries = undefined }
        },
        bind(ns) {
          return key => (dictionaries?.ns === ns && dictionaries.texts[active]?.[key]) || key
        },
      },
      effect: setup => cleanup.push(setup()),
      slots: {
        inject: (_, setup) => setup(),
        register: row => entries.set(row.name, row),
      },
    }
    ui.apply(ctx)
    const labels = () => [...entries.values()].map(row =>
      typeof row.label === 'function' ? row.label() : row.label)
    return {
      labels, switchTo: id => { active = id }, texts: () => dictionaries?.texts,
      dispose: () => { for (const fn of cleanup.reverse()) fn?.() },
    }
  }
  const first = context(), second = context()
  assert.deepEqual(first.labels(), ['代理配置', '代理'])
  first.switchTo('en')
  assert.deepEqual(first.labels(), ['Proxy settings', 'Proxy'])
  assert.deepEqual(second.labels(), ['代理配置', '代理'])
  const { zh, en } = first.texts()
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
  const placeholders = text => (text.match(/\{\w+\}/g) ?? []).sort()
  for (const key of Object.keys(zh)) {
    assert.ok(zh[key].trim() && en[key].trim(), key)
    assert.doesNotMatch(en[key], /\p{Script=Han}/u, key)
    assert.deepEqual(placeholders(zh[key]), placeholders(en[key]), key)
  }
  first.dispose()
  assert.equal(first.texts(), undefined)
  assert.deepEqual(second.labels(), ['代理配置', '代理'])
  second.dispose()
})
