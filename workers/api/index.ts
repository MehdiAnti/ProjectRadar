interface Env {
  GITHUB_CLIENT_ID: string
  GITHUB_CLIENT_SECRET: string
  GITHUB_REDIRECT_URI: string
  APP_ORIGIN: string
  SESSION_SECRET: string
  ASSETS?: { fetch(request: Request): Promise<Response> }
}

type Session = {
  accessToken: string
  refreshToken?: string
  expiresAt: number
  refreshTokenExpiresAt?: number
}

type GitHubTokenResponse = {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  refresh_token_expires_in?: number
  error?: string
}

const API_VERSION = '2022-11-28'
const SESSION_COOKIE = '__Host-projectradar_session'
const STATE_COOKIE = '__Host-projectradar_oauth_state'
const encoder = new TextEncoder()
const decoder = new TextDecoder()

function json(data: unknown, status = 200, headers = new Headers()): Response {
  headers.set('Content-Type', 'application/json; charset=utf-8')
  headers.set('Cache-Control', 'no-store')
  return new Response(JSON.stringify(data), { status, headers })
}

function cookieValue(request: Request, name: string): string | undefined {
  return request.headers.get('Cookie')?.split(';').map(part => part.trim())
    .find(part => part.startsWith(name + '='))?.slice(name.length + 1)
}

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64 + '='.repeat((4 - base64.length % 4) % 4))
  return Uint8Array.from(binary, char => char.charCodeAt(0))
}

async function encryptionKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(secret))
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

async function encryptSession(session: Session, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await encryptionKey(secret)
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(JSON.stringify(session)))
  const payload = new Uint8Array(iv.length + encrypted.byteLength)
  payload.set(iv)
  payload.set(new Uint8Array(encrypted), iv.length)
  return base64Url(payload)
}

async function decryptSession(value: string, secret: string): Promise<Session | null> {
  try {
    const payload = fromBase64Url(value)
    if (payload.length <= 12) return null
    const key = await encryptionKey(secret)
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: payload.slice(0, 12) }, key, payload.slice(12))
    const session = JSON.parse(decoder.decode(decrypted)) as Session
    if (typeof session.accessToken !== 'string' || typeof session.expiresAt !== 'number') return null
    return session
  } catch {
    return null
  }
}

function sessionCookie(value: string, maxAge: number): string {
  return `${SESSION_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`
}

function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`
}

function clearStateCookie(): string {
  return `${STATE_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`
}

function sessionMaxAge(session: Session): number {
  const expiry = session.refreshTokenExpiresAt ?? session.expiresAt
  return Math.max(0, Math.floor((expiry - Date.now()) / 1000))
}

async function refreshSession(session: Session, env: Env): Promise<Session | null> {
  if (!session.refreshToken || !env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return null
  const body = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    client_secret: env.GITHUB_CLIENT_SECRET,
    grant_type: 'refresh_token',
    refresh_token: session.refreshToken,
  })
  const response = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
  if (!response.ok) return null
  const token = await response.json() as GitHubTokenResponse
  if (!token.access_token) return null
  const now = Date.now()
  return {
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    expiresAt: now + (token.expires_in ?? 28800) * 1000,
    refreshTokenExpiresAt: token.refresh_token_expires_in
      ? now + token.refresh_token_expires_in * 1000
      : session.refreshTokenExpiresAt,
  }
}

async function getSession(request: Request, env: Env): Promise<{ session: Session | null; cookie?: string }> {
  const value = cookieValue(request, SESSION_COOKIE)
  if (!value) return { session: null }
  const session = await decryptSession(value, env.SESSION_SECRET)
  if (!session) return { session: null }
  if (session.expiresAt > Date.now() + 60_000) return { session }
  const refreshed = await refreshSession(session, env)
  if (!refreshed) return { session: null }
  const encrypted = await encryptSession(refreshed, env.SESSION_SECRET)
  return { session: refreshed, cookie: sessionCookie(encrypted, sessionMaxAge(refreshed)) }
}

async function githubFetch(path: string, accessToken: string): Promise<Response> {
  return fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${accessToken}`,
      'X-GitHub-Api-Version': API_VERSION,
      'User-Agent': 'ProjectRadar',
    },
  })
}

function appRedirect(env: Env, result?: string): Response {
  const target = new URL('/', env.APP_ORIGIN)
  if (result) target.searchParams.set('github', result)
  return Response.redirect(target.toString(), 302)
}

async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname
  if (request.method === 'GET' && path === '/api/health') {
    return json({ ok: true, service: 'projectradar-api' })
  }

  if (request.method === 'GET' && path === '/api/auth/github/start') {
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET || !env.GITHUB_REDIRECT_URI || !env.SESSION_SECRET || !env.APP_ORIGIN) {
      return json({ error: 'github_auth_not_configured' }, 503)
    }
    const state = base64Url(crypto.getRandomValues(new Uint8Array(32)))
    const codeVerifier = base64Url(crypto.getRandomValues(new Uint8Array(32)))
    const codeChallenge = base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(codeVerifier))))
    const authorize = new URL('https://github.com/login/oauth/authorize')
    authorize.searchParams.set('client_id', env.GITHUB_CLIENT_ID)
    authorize.searchParams.set('redirect_uri', env.GITHUB_REDIRECT_URI)
    authorize.searchParams.set('state', state)
    authorize.searchParams.set('scope', 'offline_access')
    authorize.searchParams.set('code_challenge', codeChallenge)
    authorize.searchParams.set('code_challenge_method', 'S256')
    const headers = new Headers({ 'Cache-Control': 'no-store', Location: authorize.toString() })
    headers.append('Set-Cookie', `${STATE_COOKIE}=${state}.${codeVerifier}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax`)
    return new Response(null, { status: 302, headers })
  }

  if (request.method === 'GET' && path === '/api/auth/github/callback') {
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    const savedState = cookieValue(request, STATE_COOKIE)
    const [expectedState, codeVerifier] = savedState?.split('.') ?? []
    const headers = new Headers({ 'Cache-Control': 'no-store' })
    headers.append('Set-Cookie', clearStateCookie())
    if (!code || !state || !expectedState || !codeVerifier || state !== expectedState) {
      headers.append('Set-Cookie', clearSessionCookie())
      headers.set('Location', new URL('/?github=state_error', env.APP_ORIGIN).toString())
      return new Response(null, { status: 302, headers })
    }
    const body = new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: env.GITHUB_REDIRECT_URI,
      code_verifier: codeVerifier,
    })
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
    const token = await response.json() as GitHubTokenResponse
    if (!response.ok || !token.access_token) {
      headers.set('Location', new URL('/?github=authorization_failed', env.APP_ORIGIN).toString())
      return new Response(null, { status: 302, headers })
    }
    const now = Date.now()
    const session: Session = {
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      expiresAt: now + (token.expires_in ?? 28800) * 1000,
      refreshTokenExpiresAt: token.refresh_token_expires_in ? now + token.refresh_token_expires_in * 1000 : undefined,
    }
    const encrypted = await encryptSession(session, env.SESSION_SECRET)
    headers.append('Set-Cookie', sessionCookie(encrypted, sessionMaxAge(session)))
    headers.set('Location', new URL('/?github=connected', env.APP_ORIGIN).toString())
    return new Response(null, { status: 302, headers })
  }

  if (request.method === 'POST' && path === '/api/auth/logout') {
    const headers = new Headers()
    headers.append('Set-Cookie', clearSessionCookie())
    return json({ ok: true }, 200, headers)
  }

  if (request.method === 'GET' && path === '/api/auth/session') {
    const result = await getSession(request, env)
    if (!result.session) {
      const headers = new Headers()
      if (cookieValue(request, SESSION_COOKIE)) headers.append('Set-Cookie', clearSessionCookie())
      return json({ authenticated: false }, 200, headers)
    }
    const response = await githubFetch('/user', result.session.accessToken)
    if (!response.ok) return json({ authenticated: false }, 200, new Headers({ 'Set-Cookie': clearSessionCookie() }))
    const user = await response.json() as { login: string; avatar_url: string; name: string | null; html_url: string }
    const headers = new Headers()
    if (result.cookie) headers.append('Set-Cookie', result.cookie)
    return json({ authenticated: true, user: { login: user.login, avatar_url: user.avatar_url, name: user.name, html_url: user.html_url } }, 200, headers)
  }

  if (request.method === 'GET' && path === '/api/github/repos') {
    const result = await getSession(request, env)
    if (!result.session) return json({ error: 'unauthenticated' }, 401, new Headers({ 'Set-Cookie': clearSessionCookie() }))
    const repositories: Array<{
      id: number; name: string; full_name: string; private: boolean; html_url: string
      description: string | null; language: string | null; default_branch: string
      updated_at: string; stargazers_count: number; forks_count: number
      owner: { login: string; avatar_url: string }
    }> = []
    let page = 1
    let hasNextPage = true
    while (hasNextPage) {
      const response = await githubFetch('/user/repos?sort=updated&direction=desc&per_page=100&affiliation=owner,collaborator,organization_member&page=' + page, result.session.accessToken)
      if (response.status === 401) return json({ error: 'github_authorization_expired' }, 401, new Headers({ 'Set-Cookie': clearSessionCookie() }))
      if (!response.ok) return json({ error: response.status === 403 ? 'github_rate_limited_or_forbidden' : 'github_api_error' }, 502)
      const batch = await response.json() as typeof repositories
      repositories.push(...batch)
      hasNextPage = Boolean(response.headers.get('Link')?.includes('rel="next"'))
      page += 1
    }
    const headers = new Headers()
    if (result.cookie) headers.append('Set-Cookie', result.cookie)
    return json({ repositories: repositories.map(repo => ({
      id: repo.id, name: repo.name, full_name: repo.full_name, private: repo.private,
      html_url: repo.html_url, description: repo.description, language: repo.language,
      default_branch: repo.default_branch, updated_at: repo.updated_at,
      stargazers_count: repo.stargazers_count, forks_count: repo.forks_count,
      owner: { login: repo.owner.login, avatar_url: repo.owner.avatar_url },
    })) }, 200, headers)
  }

  return json({ error: 'not_found' }, 404)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env)
      } catch {
        return json({ error: 'internal_server_error' }, 500)
      }
    }
    if (env.ASSETS) return env.ASSETS.fetch(request)
    return new Response('ProjectRadar API is running. Start Vite for the web app.', { status: 200 })
  },
}
