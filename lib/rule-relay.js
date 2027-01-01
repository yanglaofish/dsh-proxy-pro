/**
 * DSH and proxy-aware children can only be given a positive proxy address
 * with a bypass list. Give them a private loopback proxy and select the
 * outbound hop here, without switching process-wide settings per request.
 */
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { ruleRoute } from './proxy-core.js'

const basic = (user, password) => 'Basic ' + Buffer.from(user + ':' + password).toString('base64')
const hostname = url => url.hostname.replace(/^\[|\]$/g, '')
const hopHeaders = ['connection', 'proxy-connection', 'proxy-authenticate', 'proxy-authorization',
  'keep-alive', 'te', 'trailer', 'transfer-encoding', 'upgrade']

function endToEnd(headers) {
  const out = { ...headers }
  for (const name of hopHeaders) delete out[name]
  for (const name of (headers.connection ?? '').split(',')) delete out[name.trim().toLowerCase()]
  return out
}

// Explicit sockets never consult the proxy variables pointing back at us.
function outgoing(endpoint, headers, method, path, proxied) {
  const secure = endpoint.protocol === 'https:'
  if (proxied && (endpoint.username || endpoint.password)) {
    headers['proxy-authorization'] = basic(decodeURIComponent(endpoint.username), decodeURIComponent(endpoint.password))
  }
  return (secure ? https : http).request({
    hostname: hostname(endpoint), port: endpoint.port || (secure ? 443 : 80), method, path, headers, agent: false,
    ...(secure && { servername: net.isIP(hostname(endpoint)) ? '' : hostname(endpoint) }),
  })
}

function forward(state, req, res) {
  const url = URL.parse(req.url)
  if (!url || url.protocol !== 'http:' || url.username || url.password || url.hash) {
    res.writeHead(400).end()
    return
  }
  const { proxy } = ruleRoute(state, url)
  const headers = endToEnd(req.headers)
  headers.host = url.host
  const path = proxy ? url.href : url.pathname + url.search
  const out = outgoing(proxy ? new URL(proxy) : url, headers, req.method, path, !!proxy)
  res.once('close', () => out.destroy())
  req.once('error', () => out.destroy())
  out.once('error', () => {
    if (!res.headersSent) res.writeHead(502).end()
    else res.destroy()
  })
  out.once('response', upstream => {
    res.writeHead(upstream.statusCode, endToEnd(upstream.headers))
    upstream.on('error', () => res.destroy())
    upstream.pipe(res)
  })
  req.pipe(out)
}

function rejectTunnel(client, status) {
  client.end('HTTP/1.1 ' + status + ' ' + http.STATUS_CODES[status] + '\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
}

// Plain CONNECT tunnel: the application and destination negotiate TLS end to end.
function tunnel(state, req, client, head, scheme) {
  const parts = /^(\[[\da-f:.]+\]|[a-z0-9._-]+):(\d+)$/i.exec(req.url)
  const url = parts && URL.parse(scheme + '://' + req.url)
  if (!url || url.port === '0') return rejectTunnel(client, 400)
  const { proxy } = ruleRoute(state, url)
  const port = Number(parts[2])
  const authority = url.hostname + ':' + port
  let connected = false
  let pending
  const timer = setTimeout(() => pending?.destroy(Error('CONNECT timeout')), 15000)
  const fail = (status = 502) => {
    clearTimeout(timer)
    if (!connected && !client.destroyed) rejectTunnel(client, status)
  }
  client.once('close', () => { clearTimeout(timer); pending?.destroy() })
  function bridge(remote, initial) {
    clearTimeout(timer)
    if (client.destroyed) return remote.destroy()
    connected = true
    pending = remote
    remote.once('error', () => client.destroy())
    remote.once('close', () => client.end())
    client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
    if (initial?.length) client.write(initial)
    if (head.length) remote.write(head)
    client.pipe(remote).pipe(client)
  }
  if (!proxy) {
    const socket = net.connect({ host: hostname(url), port })
    pending = socket
    socket.once('error', () => fail())
    socket.once('connect', () => bridge(socket))
    return
  }
  const out = outgoing(new URL(proxy), { host: authority }, 'CONNECT', authority, true)
  pending = out
  out.once('error', () => fail())
  out.once('connect', (res, remote, initial) => {
    if (res.statusCode === 200) return bridge(remote, initial)
    remote.destroy()
    fail(res.statusCode === 407 ? 407 : 502)
  })
  out.end()
}

export async function startRuleRelay(state) {
  const token = randomBytes(24).toString('hex')
  // CONNECT contains only host:port. Even plain HTTP may be tunnelled, so
  // retain the original scheme in each proxy variable's local credentials.
  const httpAuth = basic('http', token)
  const httpsAuth = basic('https', token)
  const clients = new Set()
  const server = http.createServer((req, res) => {
    if (req.headers['proxy-authorization'] !== httpAuth) {
      res.writeHead(407, { 'proxy-authenticate': 'Basic realm="DSH"', connection: 'close' }).end()
      return
    }
    try { forward(state, req, res) } catch { res.writeHead(502).end() }
  })
  server.on('connect', (req, client, head) => {
    const auth = req.headers['proxy-authorization']
    if (auth !== httpAuth && auth !== httpsAuth) return rejectTunnel(client, 407)
    try { tunnel(state, req, client, head, auth === httpsAuth ? 'https' : 'http') } catch { rejectTunnel(client, 502) }
  })
  server.on('connection', socket => {
    clients.add(socket)
    socket.on('error', () => socket.destroy())
    socket.once('close', () => clients.delete(socket))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  server.unref()
  const address = ':' + token + '@127.0.0.1:' + server.address().port
  return {
    url: 'http://http' + address,
    https: 'http://https' + address,
    close(drain = false) {
      server.close()
      // Configuration edits stop accepting new requests immediately. Allow
      // in-flight model streams and downloads to finish without blocking UI.
      for (const socket of clients) {
        if (drain) socket.setTimeout(30000, () => socket.destroy())
        else socket.destroy()
      }
    },
  }
}
