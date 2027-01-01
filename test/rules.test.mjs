import test from 'node:test'
import assert from 'node:assert/strict'
import * as core from '../lib/proxy-core.js'

const config = {
  enabled: true, mode: 'rules', ruleSource: 'custom', customUrl: 'localhost:8181',
  proxyRules: 'Api.Example.COM, *.cdn.test\nexample.org:443\n10.0.0.1\n[2001:db8::1]:8443\n例子.中国',
}
const facts = { enabled: true, url: 'http://one:80', http: 'http://one:80', https: 'http://two:81', override: '*.cdn.test' }

test('规则按完整主机、子域名和目标端口分流，未命中或名单为空时直连', () => {
  const state = core.resolveProxyState(config)
  assert.equal(state.active, true)
  const match = url => core.ruleRoute(state, new URL(url)).rule
  for (const [url, expected] of [
    ['https://Api.Example.com./v1', 'api.example.com'],
    ['http://sub.api.example.com', ''],
    ['https://api.example.com.other.test', ''],
    ['https://a.b.cdn.test', '*.cdn.test'],
    ['https://cdn.test', ''],
    ['https://notcdn.test', ''],
    ['https://example.org', 'example.org:443'],
    ['http://example.org', ''],
    ['https://example.org:444', ''],
    ['https://10.0.0.1', '10.0.0.1'],
    ['https://[2001:db8::1]:8443', '[2001:db8::1]:8443'],
    ['https://xn--fsqu00a.xn--fiqs8s', 'xn--fsqu00a.xn--fiqs8s'],
  ]) assert.equal(match(url), expected, url)
  const empty = core.resolveProxyState({ ...config, proxyRules: '' })
  assert.equal(core.ruleRoute(empty, new URL('https://api.example.com')).proxy, null)
})

test('规则模式优先直连名单和回环地址，避免覆盖本机及内网例外', () => {
  const state = core.resolveProxyState({ ...config, noProxy: '.example.com,*.cdn.test:443,[2001:db8::1]',
    proxyRules: config.proxyRules + ',127.0.1.2,::1,localhost,*.localhost,[::ffff:7f00:1],0.0.0.0' })
  assert.equal(state.active, true)
  for (const host of ['api.example.com', 'img.cdn.test', '[2001:db8::1]:8443', '127.0.1.2',
    '[::1]', 'localhost', 'api.localhost', '[::ffff:7f00:1]', '0.0.0.0']) {
    const result = core.ruleRoute(state, new URL('https://' + host))
    assert.equal(result.bypassed, true, host)
    assert.equal(result.proxy, null, host)
  }
  assert.equal(core.ruleRoute(state, new URL('http://img.cdn.test')).proxy, 'http://localhost:8181')
  const wildcard = core.resolveProxyState({ ...config, noProxy: '*' })
  assert.equal(core.ruleRoute(wildcard, new URL('https://api.example.com')).proxy, null)
})

test('自定义上游不混入注册表，系统上游按协议选择并合并 ProxyOverride', () => {
  const custom = core.resolveProxyState(config, facts)
  assert.equal(custom.url, 'http://localhost:8181')
  assert.equal(core.ruleRoute(custom, new URL('https://a.cdn.test')).proxy, 'http://localhost:8181')
  const system = { ...config, ruleSource: 'system' }
  const state = core.resolveProxyState(system, facts)
  assert.equal(core.ruleRoute(state, new URL('https://a.cdn.test')).proxy, null)
  assert.equal(core.ruleRoute(state, new URL('https://api.example.com')).proxy, 'http://two:81')
  assert.equal(core.ruleRoute(state, new URL('http://api.example.com')).proxy, 'http://one:80')
  assert.equal(core.resolveProxyState(system, null).active, false)
})

test('错误规则不允许悄悄变成全局代理，也不跳过错误行只应用一部分', () => {
  for (const bad of ['*', '*foo.test', 'api.*.test', 'https://a.test', 'a.test/a', 'a.test:0',
    'foo@bar', 'a.test:65536', 'bad host', '10.0.0.0/8', '..x', 'example.com:', '*.127.0.0.1', 'a'.repeat(65)]) {
    const state = core.resolveProxyState({ ...config, proxyRules: 'ok.test\n' + bad }, facts)
    assert.equal(state.active, false, bad)
    assert.equal(state.reason, 'invalid-rules', bad)
  }
})
