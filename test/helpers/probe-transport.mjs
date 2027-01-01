// 仅替换网络传输，供真实插件执行诊断；不访问用户代理或公网。
export const probes = { proxy: 200, direct: 200, calls: [] }
export const getGlobalDispatcher = () => ({ channel: 'policy' })
export class Agent {
  channel = 'direct'
  async close() {}
}
export class ProxyAgent extends Agent {
  channel = 'proxy'
  constructor(proxyUrl) { super(); this.proxyUrl = proxyUrl }
}
export async function fetch(url, { method, dispatcher }) {
  const channel = dispatcher.channel
  probes.calls.push({ channel, method, url: String(url), proxyUrl: dispatcher.proxyUrl })
  const result = probes[channel]
  if (typeof result === 'function') return result(method)
  if (result instanceof Error) throw result
  return { status: result }
}
