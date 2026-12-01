import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../workers/api/index.ts'

const env = {
  GITHUB_CLIENT_ID: 'test-client-id',
  GITHUB_CLIENT_SECRET: 'test-client-secret',
  GITHUB_REDIRECT_URI: 'https://app.example.test/api/auth/github/callback',
  GITHUB_APP_SLUG: 'project-radar',
  APP_ORIGIN: 'https://app.example.test',
  SESSION_SECRET: 'this-is-a-test-session-secret-with-more-than-32-bytes',
}

const jsonResponse = (value, headers = {}) => new Response(JSON.stringify(value), {
  status: 200,
  headers: { 'Content-Type': 'application/json', ...headers },
})

test('GitHub OAuth uses state and PKCE, stores an encrypted session, and paginates repositories', async () => {
  const originalFetch = globalThis.fetch
  const requestedPages = []
  let exchangedVerifier = ''
  let installationSlug = 'project-radar'

  globalThis.fetch = async (input, init = {}) => {
    const url = String(input)
    if (url === 'https://api.github.com/applications/test-client-id/grant' && init.method === 'DELETE') {
      assert.equal(new Headers(init.headers).get('Authorization'), 'Basic ' + btoa('test-client-id:test-client-secret'))
      assert.equal(JSON.parse(init.body).access_token, 'ghu_test_access_token')
      return new Response(null, { status: 204 })
    }
    if (url === 'https://github.com/login/oauth/access_token') {
      const body = new URLSearchParams(init.body)
      exchangedVerifier = body.get('code_verifier')
      assert.equal(body.get('code'), 'test-code')
      return jsonResponse({
        access_token: 'ghu_test_access_token',
        refresh_token: 'ghr_test_refresh_token',
        expires_in: 28800,
        refresh_token_expires_in: 15897600,
      })
    }
    if (url === 'https://api.github.com/user/installations?per_page=100&page=1') {
      return jsonResponse({ installations: [{ id: 12345, app_slug: installationSlug }] })
    }
    if (url === 'https://api.github.com/user') {
      assert.match(new Headers(init.headers).get('Authorization'), /^Bearer ghu_test_access_token$/)
      return jsonResponse({ login: 'test-user', name: 'Test User', avatar_url: 'https://example.test/avatar.png', html_url: 'https://github.com/test-user' })
    }
    if (url === 'https://api.github.com/repos/test-user/first-repo') {
      return jsonResponse({ full_name: 'test-user/first-repo' })
    }
    if (url === 'https://api.github.com/repos/test-user/first-repo/actions/runs?per_page=1') return jsonResponse({ total_count: 1, workflow_runs: [{ id: 7, name: 'CI', status: 'completed', conclusion: 'success' }] })
    if (url === 'https://api.github.com/repos/test-user/second-repo/actions/runs?per_page=1') return jsonResponse({ total_count: 1, workflow_runs: [{ id: 8, name: 'CI', status: 'completed', conclusion: 'failure' }] })
    if (url === 'https://api.github.com/repos/test-user/first-repo/actions/runs?per_page=20') {
      return jsonResponse({ total_count: 1, workflow_runs: [{ id: 7, name: 'CI', status: 'completed', conclusion: 'success' }] })
    }
    if (url === 'https://api.github.com/repos/test-user/first-repo/pulls?state=all&sort=updated&direction=desc&per_page=20') {
      return jsonResponse([{ number: 12, title: 'Improve dashboard', state: 'open' }])
    }
    if (url === 'https://api.github.com/repos/test-user/first-repo/deployments?per_page=100&page=1') return jsonResponse([{ id: 31, environment: 'production', task: 'deploy', sha: 'abc123', created_at: '2026-11-30T12:00:00Z' }])
    if (url === 'https://api.github.com/repos/test-user/first-repo/deployments/31/statuses?per_page=1') {
      return jsonResponse([{ state: 'success', environment_url: 'https://example.test' }])
    }
    if (url === 'https://api.github.com/repos/test-user/first-repo/commits?per_page=20') {
      return jsonResponse([{ sha: 'abc123', html_url: 'https://github.com/test-user/first-repo/commit/abc123', commit: { message: 'Add monitoring', author: { name: 'Test User', date: '2026-11-30T12:00:00Z' } }, author: { login: 'test-user' } }])
    }
    if (url.startsWith('https://api.github.com/user/installations/12345/repositories?')) {
      const page = Number(new URL(url).searchParams.get('page'))
      requestedPages.push(page)
      const repo = (id, name) => ({
        id, name, full_name: 'test-user/' + name, private: false,
        html_url: 'https://github.com/test-user/' + name, description: null,
        language: 'TypeScript', default_branch: 'main', updated_at: '2026-11-30T12:00:00Z',
        stargazers_count: 0, forks_count: 0, owner: { login: 'test-user', avatar_url: 'https://example.test/avatar.png' },
      })
      return page === 1
        ? jsonResponse({ repositories: [repo(1, 'first-repo')] }, { Link: '<https://api.github.com/user/installations/12345/repositories?page=2>; rel="next"' })
        : jsonResponse({ repositories: [repo(2, 'second-repo')] })
    }
    throw new Error('Unexpected fetch: ' + url)
  }

  try {
    const start = await worker.fetch(new Request('https://app.example.test/api/auth/github/start'), env)
    assert.equal(start.status, 302)
    const install = new URL(start.headers.get('Location'))
    const state = install.searchParams.get('state')
    const stateCookie = start.headers.get('Set-Cookie').match(/__Host-projectradar_oauth_state=([^;]+)/)?.[1]
    assert.ok(state)
    assert.ok(stateCookie)
    assert.equal(install.origin, 'https://github.com')
    assert.equal(install.pathname, '/apps/project-radar/installations/new')
    const [cookieState, verifier] = stateCookie.split('.')
    assert.equal(cookieState, state)

    const invalidSetup = await worker.fetch(new Request('https://app.example.test/api/auth/github/setup?installation_id=12345&setup_action=install&state=wrong', {
      headers: { Cookie: '__Host-projectradar_oauth_state=' + stateCookie },
    }), env)
    assert.match(invalidSetup.headers.get('Location'), /github=installation_failed/)

    const setup = await worker.fetch(new Request('https://app.example.test/api/auth/github/setup?installation_id=12345&setup_action=install&state=' + state, {
      headers: { Cookie: '__Host-projectradar_oauth_state=' + stateCookie },
    }), env)
    assert.equal(setup.status, 302)
    const authorization = new URL(setup.headers.get('Location'))
    assert.equal(authorization.origin, 'https://github.com')
    assert.equal(authorization.pathname, '/login/oauth/authorize')
    assert.equal(authorization.searchParams.get('code_challenge_method'), 'S256')
    assert.equal(authorization.searchParams.get('scope'), 'offline_access')
    const setupCookie = setup.headers.get('Set-Cookie').match(/__Host-projectradar_oauth_state=([^;]+)/)?.[1]
    assert.equal(setupCookie.split('.')[2], '12345')
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
    const challenge = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/=/g, '').replaceAll('+', '-').replaceAll('/', '_')
    assert.equal(authorization.searchParams.get('code_challenge'), challenge)

    const invalidCallback = await worker.fetch(new Request('https://app.example.test/api/auth/github/callback?code=test-code&state=wrong', {
      headers: { Cookie: '__Host-projectradar_oauth_state=' + setupCookie },
    }), env)
    assert.match(invalidCallback.headers.get('Location'), /github=state_error/)

    const callback = await worker.fetch(new Request('https://app.example.test/api/auth/github/callback?code=test-code&state=' + state, {
      headers: { Cookie: '__Host-projectradar_oauth_state=' + setupCookie },
    }), env)
    assert.equal(callback.status, 302)
    assert.match(callback.headers.get('Location'), /github=connected/)
    assert.equal(exchangedVerifier, verifier)
    const setCookies = callback.headers.get('Set-Cookie')
    const sessionToken = setCookies.match(/__Host-projectradar_session=([^;,]+)/)?.[1]
    assert.ok(sessionToken)
    assert.match(setCookies, /HttpOnly/)
    assert.match(setCookies, /Secure/)
    assert.doesNotMatch(sessionToken, /ghu_test_access_token/)

    const session = await worker.fetch(new Request('https://app.example.test/api/auth/session', {
      headers: { Cookie: '__Host-projectradar_session=' + sessionToken },
    }), env)
    assert.deepEqual(await session.json(), {
      authenticated: true,
      user: { login: 'test-user', avatar_url: 'https://example.test/avatar.png', name: 'Test User', html_url: 'https://github.com/test-user' },
    })

    const repositories = await worker.fetch(new Request('https://app.example.test/api/github/repos', {
      headers: { Cookie: '__Host-projectradar_session=' + sessionToken },
    }), env)
    const data = await repositories.json()
    assert.deepEqual(data.repositories.map(repo => repo.full_name), ['test-user/first-repo', 'test-user/second-repo'])
    assert.deepEqual(requestedPages, [1, 2])

    const monitoredRepo = 'test-user%2Ffirst-repo'
    const workflows = await worker.fetch(new Request('https://app.example.test/api/github/workflows?repo=' + monitoredRepo, {
      headers: { Cookie: '__Host-projectradar_session=' + sessionToken },
    }), env)
    assert.equal((await workflows.json()).runs[0].name, 'CI')

    const pulls = await worker.fetch(new Request('https://app.example.test/api/github/pulls?repo=' + monitoredRepo, {
      headers: { Cookie: '__Host-projectradar_session=' + sessionToken },
    }), env)
    assert.equal((await pulls.json()).pull_requests[0].number, 12)

    const deployments = await worker.fetch(new Request('https://app.example.test/api/github/deployments?repo=' + monitoredRepo + '&since=2026-11-30T00%3A00%3A00.000Z', {
      headers: { Cookie: '__Host-projectradar_session=' + sessionToken },
    }), env)
    const deploymentData = await deployments.json()
    assert.equal(deploymentData.deployments[0].latest_status.state, 'success')
    assert.equal(deploymentData.today_count, 1)
    assert.equal(deploymentData.today_complete, true)

    const health = await worker.fetch(new Request('https://app.example.test/api/github/health', {
      headers: { Cookie: '__Host-projectradar_session=' + sessionToken },
    }), env)
    const healthData = await health.json()
    assert.equal(healthData.total, 2)
    assert.equal(healthData.healthy, 1)
    assert.equal(healthData.failing, 1)
    assert.equal(healthData.unknown, 0)

    const activity = await worker.fetch(new Request('https://app.example.test/api/github/activity?repo=' + monitoredRepo, {
      headers: { Cookie: '__Host-projectradar_session=' + sessionToken },
    }), env)
    assert.equal((await activity.json()).commits[0].message, 'Add monitoring')

    const outsideInstallation = await worker.fetch(new Request('https://app.example.test/api/github/workflows?repo=test-user%2Fnot-installed', {
      headers: { Cookie: '__Host-projectradar_session=' + sessionToken },
    }), env)
    assert.equal(outsideInstallation.status, 404)

    const missingRepo = await worker.fetch(new Request('https://app.example.test/api/github/workflows', {
      headers: { Cookie: '__Host-projectradar_session=' + sessionToken },
    }), env)
    assert.equal(missingRepo.status, 400)

    const logout = await worker.fetch(new Request('https://app.example.test/api/auth/logout', {
      method: 'POST',
      headers: {
        Origin: 'https://app.example.test',
        Cookie: '__Host-projectradar_session=' + sessionToken,
      },
    }), env)
    assert.equal(logout.status, 200)
    assert.deepEqual(await logout.json(), { ok: true, revoked: true })
    const clearedCookies = logout.headers.getSetCookie()
    assert.equal(clearedCookies.length, 2)
    assert.ok(clearedCookies.some(cookie => cookie.startsWith('__Host-projectradar_session=') && cookie.includes('Max-Age=0')))
    assert.ok(clearedCookies.some(cookie => cookie.startsWith('__Host-projectradar_oauth_state=') && cookie.includes('Max-Age=0')))

    const crossOriginLogout = await worker.fetch(new Request('https://app.example.test/api/auth/logout', {
      method: 'POST',
      headers: { Origin: 'https://attacker.example' },
    }), env)
    assert.equal(crossOriginLogout.status, 403)
    assert.equal(crossOriginLogout.headers.getSetCookie().length, 0)

    installationSlug = 'different-app'
    const secondStart = await worker.fetch(new Request('https://app.example.test/api/auth/github/start'), env)
    const secondState = new URL(secondStart.headers.get('Location')).searchParams.get('state')
    const secondCookie = secondStart.headers.get('Set-Cookie').match(/__Host-projectradar_oauth_state=([^;]+)/)?.[1]
    const secondSetup = await worker.fetch(new Request('https://app.example.test/api/auth/github/setup?installation_id=12345&setup_action=install&state=' + secondState, {
      headers: { Cookie: '__Host-projectradar_oauth_state=' + secondCookie },
    }), env)
    const secondOAuthCookie = secondSetup.headers.get('Set-Cookie').match(/__Host-projectradar_oauth_state=([^;]+)/)?.[1]
    const rejectedInstallation = await worker.fetch(new Request('https://app.example.test/api/auth/github/callback?code=test-code&state=' + secondState, {
      headers: { Cookie: '__Host-projectradar_oauth_state=' + secondOAuthCookie },
    }), env)
    assert.match(rejectedInstallation.headers.get('Location'), /github=installation_not_accessible/)
    assert.equal(rejectedInstallation.headers.getSetCookie().some(cookie => cookie.startsWith('__Host-projectradar_session=')), false)
  } finally {
    globalThis.fetch = originalFetch
  }
})
