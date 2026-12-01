interface Env {
  GITHUB_CLIENT_ID: string
  GITHUB_CLIENT_SECRET: string
  GITHUB_REDIRECT_URI: string
  GITHUB_APP_SLUG: string
  APP_ORIGIN: string
  SESSION_SECRET: string
  ASSETS?: { fetch(request: Request): Promise<Response> }
}

type Session = {
  accessToken: string
  refreshToken?: string
  expiresAt: number
  refreshTokenExpiresAt?: number
  installationId: string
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
    if (typeof session.accessToken !== 'string' || typeof session.expiresAt !== 'number'
      || typeof session.installationId !== 'string' || !/^\d+$/.test(session.installationId)) return null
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
    installationId: session.installationId,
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




async function userCanAccessInstallation(installationId: string, appSlug: string, accessToken: string): Promise<boolean> {
  let page = 1
  let hasNextPage = true
  while (hasNextPage) {
    const response = await githubFetch('/user/installations?per_page=100&page=' + page, accessToken)
    if (!response.ok) return false
    const data = await response.json() as { installations?: Array<{ id?: number; app_slug?: string }> }
    if ((data.installations ?? []).some(installation =>
      String(installation.id) === installationId && installation.app_slug === appSlug,
    )) return true
    hasNextPage = Boolean(response.headers.get('Link')?.includes('rel="next"'))
    page += 1
  }
  return false
}

async function listInstallationRepositories(installationId: string, accessToken: string) {
  const repositories: Array<Record<string, any>> = []
  let page = 1
  let hasNextPage = true
  while (hasNextPage) {
    const response = await githubFetch(
      '/user/installations/' + installationId + '/repositories?per_page=100&page=' + page,
      accessToken,
    )
    if (!response.ok) return { response, repositories: null }
    const data = await response.json() as { repositories?: Array<Record<string, any>> }
    repositories.push(...(data.repositories ?? []))
    hasNextPage = Boolean(response.headers.get('Link')?.includes('rel="next"'))
    page += 1
  }
  return { response: null, repositories }
}

async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname
  if (request.method === 'GET' && path === '/api/health') {
    return json({ ok: true, service: 'projectradar-api' })
  }

  if (request.method === 'GET' && path === '/api/auth/github/start') {
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET || !env.GITHUB_REDIRECT_URI
      || !env.GITHUB_APP_SLUG || !/^[a-z0-9-]+$/.test(env.GITHUB_APP_SLUG)
      || !env.APP_ORIGIN || !env.SESSION_SECRET || encoder.encode(env.SESSION_SECRET).length < 32) {
      return json({ error: 'github_auth_not_configured' }, 503)
    }
    const state = base64Url(crypto.getRandomValues(new Uint8Array(32)))
    const codeVerifier = base64Url(crypto.getRandomValues(new Uint8Array(32)))
    const install = new URL('https://github.com/apps/' + env.GITHUB_APP_SLUG + '/installations/new')
    install.searchParams.set('state', state)
    const headers = new Headers({ 'Cache-Control': 'no-store', Location: install.toString() })
    headers.append('Set-Cookie', `${STATE_COOKIE}=${state}.${codeVerifier}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax`)
    return new Response(null, { status: 302, headers })
  }

  if (request.method === 'GET' && path === '/api/auth/github/setup') {
    const installationId = url.searchParams.get('installation_id') ?? ''
    const setupAction = url.searchParams.get('setup_action')
    const state = url.searchParams.get('state')
    const savedState = cookieValue(request, STATE_COOKIE)
    const [expectedState, codeVerifier] = savedState?.split('.') ?? []
    const headers = new Headers({ 'Cache-Control': 'no-store' })
    if (!state || !expectedState || !codeVerifier || state !== expectedState
      || !/^\d+$/.test(installationId) || !Number.isSafeInteger(Number(installationId))
      || !['install', 'update'].includes(setupAction ?? '')) {
      headers.append('Set-Cookie', clearStateCookie())
      headers.set('Location', new URL('/?github=installation_failed', env.APP_ORIGIN).toString())
      return new Response(null, { status: 302, headers })
    }
    headers.append('Set-Cookie', `${STATE_COOKIE}=${state}.${codeVerifier}.${installationId}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax`)
    const challenge = base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(codeVerifier))))
    const authorize = new URL('https://github.com/login/oauth/authorize')
    authorize.searchParams.set('client_id', env.GITHUB_CLIENT_ID)
    authorize.searchParams.set('redirect_uri', env.GITHUB_REDIRECT_URI)
    authorize.searchParams.set('state', state)
    authorize.searchParams.set('scope', 'offline_access')
    authorize.searchParams.set('code_challenge', challenge)
    authorize.searchParams.set('code_challenge_method', 'S256')
    headers.set('Location', authorize.toString())
    return new Response(null, { status: 302, headers })
  }

  if (request.method === 'GET' && path === '/api/auth/github/callback') {
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    const savedState = cookieValue(request, STATE_COOKIE)
    const [expectedState, codeVerifier, installationId] = savedState?.split('.') ?? []
    const headers = new Headers({ 'Cache-Control': 'no-store' })
    headers.append('Set-Cookie', clearStateCookie())
    if (!code || !state || !expectedState || !codeVerifier || !installationId
      || state !== expectedState || !/^\d+$/.test(installationId)) {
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
    if (!await userCanAccessInstallation(installationId, env.GITHUB_APP_SLUG, token.access_token)) {
      headers.set('Location', new URL('/?github=installation_not_accessible', env.APP_ORIGIN).toString())
      return new Response(null, { status: 302, headers })
    }
    const now = Date.now()
    const session: Session = {
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      expiresAt: now + (token.expires_in ?? 28800) * 1000,
      refreshTokenExpiresAt: token.refresh_token_expires_in ? now + token.refresh_token_expires_in * 1000 : undefined,
      installationId,
    }
    const encrypted = await encryptSession(session, env.SESSION_SECRET)
    headers.append('Set-Cookie', sessionCookie(encrypted, sessionMaxAge(session)))
    headers.set('Location', new URL('/?github=connected', env.APP_ORIGIN).toString())
    return new Response(null, { status: 302, headers })
  }

  if (request.method === 'POST' && path === '/api/auth/logout') {
    if (request.headers.get('Origin') !== env.APP_ORIGIN) {
      return json({ error: 'invalid_origin' }, 403)
    }
    const headers = new Headers()
    headers.append('Set-Cookie', clearSessionCookie())
    headers.append('Set-Cookie', clearStateCookie())
    const result = await getSession(request, env)
    if (!result.session) return json({ ok: true, revoked: false }, 200, headers)
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
      return json({ ok: true, revoked: false }, 200, headers)
    }
    try {
      const credentials = btoa(env.GITHUB_CLIENT_ID + ':' + env.GITHUB_CLIENT_SECRET)
      const revoke = await fetch('https://api.github.com/applications/' + encodeURIComponent(env.GITHUB_CLIENT_ID) + '/grant', {
        method: 'DELETE',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: 'Basic ' + credentials,
          'Content-Type': 'application/json',
          'X-GitHub-Api-Version': API_VERSION,
        },
        body: JSON.stringify({ access_token: result.session.accessToken }),
      })
      return json({ ok: true, revoked: revoke.status === 204 || revoke.status === 404 }, 200, headers)
    } catch {
      return json({ ok: true, revoked: false }, 200, headers)
    }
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
    const listed = await listInstallationRepositories(result.session.installationId, result.session.accessToken)
    if (!listed.repositories) {
      return json({ error: listed.response?.status === 403 ? 'github_permission_missing_or_rate_limited' : 'github_installation_unavailable' }, listed.response?.status === 403 ? 403 : 502)
    }
    const headers = new Headers()
    if (result.cookie) headers.append('Set-Cookie', result.cookie)
    return json({ repositories: listed.repositories.map(repo => ({
      id: repo.id, name: repo.name, full_name: repo.full_name, private: repo.private,
      html_url: repo.html_url, description: repo.description, language: repo.language,
      default_branch: repo.default_branch, updated_at: repo.updated_at,
      stargazers_count: repo.stargazers_count, forks_count: repo.forks_count,
      owner: { login: repo.owner?.login, avatar_url: repo.owner?.avatar_url },
    })) }, 200, headers)
  }


  if (request.method === 'GET' && path === '/api/github/health') {
    const result = await getSession(request, env)
    if (!result.session) return json({ error: 'unauthenticated' }, 401, new Headers({ 'Set-Cookie': clearSessionCookie() }))
    const listed = await listInstallationRepositories(result.session.installationId, result.session.accessToken)
    if (!listed.repositories) return json({ error: 'github_installation_unavailable' }, listed.response?.status === 403 ? 403 : 502)
    const repositories: Array<{ full_name: string; status: 'healthy' | 'failing' | 'unknown'; latest_run: { name?: unknown; html_url?: unknown; conclusion?: unknown; created_at?: unknown } | null }> = []
    for (let offset = 0; offset < listed.repositories.length; offset += 10) {
      const batch = listed.repositories.slice(offset, offset + 10)
      const results = await Promise.all(batch.map(async repo => {
        const response = await githubFetch('/repos/' + repo.full_name + '/actions/runs?per_page=1', result.session!.accessToken)
        if (!response.ok) return { full_name: String(repo.full_name), status: 'unknown' as const, latest_run: null }
        const data = await response.json() as { workflow_runs?: Array<Record<string, unknown>> }
        const latest = data.workflow_runs?.[0]
        const status = latest?.conclusion === 'success' ? 'healthy'
          : latest?.conclusion === 'failure' ? 'failing' : 'unknown'
        return { full_name: String(repo.full_name), status: status as 'healthy' | 'failing' | 'unknown', latest_run: latest ? { name: latest.name, html_url: latest.html_url, conclusion: latest.conclusion, created_at: latest.created_at } : null }
      }))
      repositories.push(...results)
    }
    const headers = new Headers()
    if (result.cookie) headers.append('Set-Cookie', result.cookie)
    return json({
      total: repositories.length,
      healthy: repositories.filter(repo => repo.status === 'healthy').length,
      failing: repositories.filter(repo => repo.status === 'failing').length,
      unknown: repositories.filter(repo => repo.status === 'unknown').length,
      repositories,
    }, 200, headers)
  }

  if (request.method === 'GET' && [
    '/api/github/workflows', '/api/github/pulls', '/api/github/deployments', '/api/github/activity',
  ].includes(path)) {
    const result = await getSession(request, env)
    if (!result.session) return json({ error: 'unauthenticated' }, 401, new Headers({ 'Set-Cookie': clearSessionCookie() }))

    const fullName = url.searchParams.get('repo') ?? ''
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName)) {
      return json({ error: 'repository_required' }, 400)
    }

    const installationRepos = await listInstallationRepositories(result.session.installationId, result.session.accessToken)
    if (!installationRepos.repositories) {
      return json({ error: 'github_installation_unavailable' }, installationRepos.response?.status === 403 ? 403 : 502)
    }
    if (!installationRepos.repositories.some(repo => String(repo.full_name).toLowerCase() === fullName.toLowerCase())) {
      return json({ error: 'repository_not_in_installation' }, 404)
    }

    const repositoryResponse = await githubFetch('/repos/' + fullName, result.session.accessToken)
    if (!repositoryResponse.ok) {
      return json({ error: repositoryResponse.status === 404 ? 'repository_not_found_or_not_accessible' : 'github_api_error' }, repositoryResponse.status === 404 ? 404 : 502)
    }

    const headers = new Headers()
    if (result.cookie) headers.append('Set-Cookie', result.cookie)
    const sinceValue = url.searchParams.get('since')
    const since = sinceValue ? Date.parse(sinceValue) : NaN
    if (path === '/api/github/deployments' && (!sinceValue || !Number.isFinite(since))) return json({ error: 'valid_since_required' }, 400, headers)

    const endpoint = path === '/api/github/workflows'
      ? '/repos/' + fullName + '/actions/runs?per_page=20'
      : path === '/api/github/pulls'
        ? '/repos/' + fullName + '/pulls?state=all&sort=updated&direction=desc&per_page=20'
        : path === '/api/github/deployments'
          ? '/repos/' + fullName + '/deployments?per_page=100&page=1'
          : '/repos/' + fullName + '/commits?per_page=20'

    const response = await githubFetch(endpoint, result.session.accessToken)
    if (!response.ok) {
      const error = response.status === 403
        ? 'github_permission_missing_or_rate_limited'
        : response.status === 404
          ? 'github_feature_unavailable'
          : 'github_api_error'
      return json({ error }, response.status === 403 ? 403 : 502, headers)
    }

    const data = await response.json() as Array<Record<string, unknown>> | { workflow_runs?: Array<Record<string, unknown>>; total_count?: number }
    if (path === '/api/github/workflows') {
      const runs = (data as { workflow_runs?: Array<Record<string, unknown>>; total_count?: number }).workflow_runs ?? []
      return json({ repository: fullName, total_count: (data as { total_count?: number }).total_count ?? runs.length, runs }, 200, headers)
    }
    if (path === '/api/github/pulls') return json({ repository: fullName, pull_requests: data }, 200, headers)
    if (path === '/api/github/deployments') {
      const today = (data as Array<Record<string, unknown>>).filter(item =>
        typeof item.created_at === 'string' && Date.parse(item.created_at) >= since,
      )
      let page = 1
      let hasNextPage = Boolean(response.headers.get('Link')?.includes('rel="next"'))
      if ((data as Array<Record<string, unknown>>).some(item => typeof item.created_at === 'string' && Date.parse(item.created_at) < since)) hasNextPage = false
      let complete = true
      while (hasNextPage && page < 10) {
        page += 1
        const pageResponse = await githubFetch('/repos/' + fullName + '/deployments?per_page=100&page=' + page, result.session!.accessToken)
        if (!pageResponse.ok) { complete = false; break }
        const pageItems = await pageResponse.json() as Array<Record<string, unknown>>
        today.push(...pageItems.filter(item => typeof item.created_at === 'string' && Date.parse(item.created_at) >= since))
        hasNextPage = Boolean(pageResponse.headers.get('Link')?.includes('rel="next"'))
        if (!pageItems.length || pageItems.some(item => typeof item.created_at === 'string' && Date.parse(item.created_at) < since)) hasNextPage = false
      }
      if (hasNextPage) complete = false
      const recent = (data as Array<Record<string, unknown>>).slice(0, 10)
      const withStatuses = await Promise.all(recent.slice(0, 5).map(async deployment => {
        const statusResponse = await githubFetch('/repos/' + fullName + '/deployments/' + deployment.id + '/statuses?per_page=1', result.session!.accessToken)
        if (!statusResponse.ok) return { ...deployment, latest_status: null }
        const statuses = await statusResponse.json() as Array<Record<string, unknown>>
        return { ...deployment, latest_status: statuses[0] ?? null }
      }))
      const deployments = recent.map(item => withStatuses.find(value => value.id === item.id) ?? { ...item, latest_status: null })
      return json({ repository: fullName, deployments, today_count: today.length, today_complete: complete }, 200, headers)
    }
    return json({
      repository: fullName,
      commits: (data as Array<Record<string, unknown>>).map(commit => ({
        sha: commit.sha,
        html_url: commit.html_url,
        message: (commit.commit as { message?: string } | undefined)?.message,
        author: (commit.author as { login?: string; avatar_url?: string } | null)?.login ?? (commit.commit as { author?: { name?: string } } | undefined)?.author?.name ?? 'Unknown',
        date: (commit.commit as { author?: { date?: string } } | undefined)?.author?.date,
      })),
    }, 200, headers)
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
