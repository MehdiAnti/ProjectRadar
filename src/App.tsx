import { useEffect, useMemo, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, Boxes, Check,
  Clock3, Cloud, GitBranch, GitCommitHorizontal, GitPullRequest,
  LayoutDashboard, ListFilter, Moon, RefreshCw, Search,
  Settings2, ShieldCheck, Sun, Workflow, X, Languages, Github,
  ExternalLink, CircleDot, AlertTriangle,
} from 'lucide-react'

type Locale = 'en' | 'fa'
type GithubRepository = { id: number; name: string; full_name: string; private: boolean; html_url: string; description: string | null; language: string | null; default_branch: string; updated_at: string; stargazers_count: number; forks_count: number; owner: { login: string; avatar_url: string } }
type GithubUser = { login: string; name: string | null; avatar_url: string; html_url: string }
type WorkflowRun = { id: number; name: string; display_title?: string; html_url: string; status: string; conclusion: string | null; head_branch: string; created_at: string; run_started_at?: string; updated_at: string }
type PullRequest = { number: number; title: string; html_url: string; state: string; draft: boolean; user: { login: string }; updated_at: string }
type Deployment = { id: number; environment: string; created_at: string; sha: string; task: string; latest_status: { state: string; environment_url?: string; created_at: string } | null }
type Commit = { sha: string; html_url: string; message: string; author: string; date: string }
type HealthSummary = { total: number; healthy: number; failing: number; unknown: number; repositories: Array<{ full_name: string; status: 'healthy' | 'failing' | 'unknown'; latest_run: { name?: string; html_url?: string; conclusion?: string | null; created_at?: string } | null }> }
const copy = {
  en: {
    overview: 'Overview', repositories: 'Repositories', workflows: 'Workflows', deployments: 'Deployments', pullRequests: 'Pull requests', activity: 'Activity', reports: 'Health reports', settings: 'Settings',
    workspace: 'WORKSPACE', monitoring: 'MONITORING', command: 'COMMAND CENTER', greeting: 'Project overview', subtitle: "Here's what's happening across your projects today.", addRepo: 'Add repository', allProjects: 'All projects', totalRepos: 'Total repositories', healthy: 'Healthy projects', failing: 'Failed runs', deploymentsToday: 'Deployments today', fromLastWeek: 'vs. last week', projectHealth: 'GitHub repositories', viewAll: 'View all', recentRuns: 'Recent workflow runs', seeWorkflows: 'All workflows', latestActivity: 'Latest activity', connected: 'All systems operational', repo: 'Repository', status: 'Visibility', lastUpdated: 'Last updated', language: 'Language', search: 'Search GitHub data...', all: 'All', success: 'Success', failed: 'Failed', running: 'Running', attention: 'Attention', healthyStatus: 'Healthy', failedStatus: 'Failed', runningStatus: 'Running', attentionStatus: 'Attention', light: 'Light mode', dark: 'Dark mode', english: 'English', persian: 'فارسی', noResults: 'No repositories match your search.', demo: 'DEMO DATA', overviewNav: 'Overview', liveRepos: 'LIVE REPOSITORIES', connectGithub: 'Connect GitHub', refresh: 'Refresh', private: 'Private', public: 'Public', signOut: 'Disconnect', account: 'GitHub account', viewProfile: 'View GitHub profile',
  },
  fa: {
    overview: 'نمای کلی', repositories: 'مخازن', workflows: 'گردش‌کارها', deployments: 'استقرارها', pullRequests: 'درخواست‌های ادغام', activity: 'فعالیت‌ها', reports: 'گزارش سلامت', settings: 'تنظیمات',
    workspace: 'فضای کاری', monitoring: 'پایش', command: 'مرکز فرماندهی', greeting: 'نمای کلی پروژه‌ها', subtitle: 'آخرین وضعیت پروژه‌هایت را در یک نگاه ببین.', addRepo: 'افزودن مخزن', allProjects: 'همه پروژه‌ها', totalRepos: 'کل مخازن', healthy: 'پروژه‌های سالم', failing: 'اجراهای ناموفق', deploymentsToday: 'استقرارهای امروز', fromLastWeek: 'نسبت به هفته قبل', projectHealth: 'مخازن GitHub', viewAll: 'مشاهده همه', recentRuns: 'آخرین اجرای گردش‌کارها', seeWorkflows: 'همه گردش‌کارها', latestActivity: 'آخرین فعالیت‌ها', connected: 'همه سامانه‌ها عملیاتی هستند', repo: 'مخزن', status: 'دسترسی', lastUpdated: 'آخرین به‌روزرسانی', language: 'زبان', search: 'جست‌وجو در داده‌های GitHub...', all: 'همه', success: 'موفق', failed: 'ناموفق', running: 'در حال اجرا', attention: 'نیازمند بررسی', healthyStatus: 'سالم', failedStatus: 'ناموفق', runningStatus: 'در حال اجرا', attentionStatus: 'نیازمند بررسی', light: 'حالت روشن', dark: 'حالت تاریک', english: 'English', persian: 'فارسی', noResults: 'مخزنی با این جست‌وجو پیدا نشد.', demo: 'داده نمایشی', overviewNav: 'نمای کلی', liveRepos: 'مخازن زنده', connectGithub: 'اتصال GitHub', refresh: 'به‌روزرسانی', private: 'خصوصی', public: 'عمومی', signOut: 'قطع اتصال', account: 'حساب GitHub', viewProfile: 'مشاهده پروفایل GitHub',
  },
}
function StatusPill({ status, fa }: { status: string; fa: boolean }) {
  const cls = status.toLowerCase() === 'failure' ? 'failed' : status.toLowerCase() === 'in_progress' ? 'running' : status.toLowerCase()
  const labels: Record<string, string> = fa ? { healthy: 'سالم', attention: 'نیازمند بررسی', failed: 'ناموفق', running: 'در حال اجرا', success: 'موفق', private: 'خصوصی', public: 'عمومی' } : {}
  return <span className={`status-pill ${cls}`}><i />{labels[cls] || status}</span>
}
function App() {
  const [locale, setLocale] = useState<Locale>(() => localStorage.getItem('projectradar-locale') === 'fa' ? 'fa' : 'en')
  const [theme, setTheme] = useState<'dark' | 'light'>(() => localStorage.getItem('projectradar-theme') === 'light' ? 'light' : 'dark')
  const [active, setActive] = useState('overview')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [notice, setNotice] = useState('')
  const [repositories, setRepositories] = useState<GithubRepository[]>([])
  const [selectedRepo, setSelectedRepo] = useState('')
  const [repositoriesExpanded, setRepositoriesExpanded] = useState(false)
  const [workflowRuns, setWorkflowRuns] = useState<WorkflowRun[]>([])
  const [pullRequests, setPullRequests] = useState<PullRequest[]>([])
  const [deployments, setDeployments] = useState<Deployment[]>([])
  const [commits, setCommits] = useState<Commit[]>([])
  const [healthSummary, setHealthSummary] = useState<HealthSummary | null>(null)
  const [deploymentsToday, setDeploymentsToday] = useState({ count: 0, complete: true })
  const [disconnectConfirm, setDisconnectConfirm] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [monitorLoading, setMonitorLoading] = useState(false)
  const [monitorRefresh, setMonitorRefresh] = useState(0)
  const [monitorError, setMonitorError] = useState('')
  const [githubUser, setGithubUser] = useState<GithubUser | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [repoLoading, setRepoLoading] = useState(false)
  const [apiError, setApiError] = useState('')
  const t = copy[locale]
  const fa = locale === 'fa'
  useEffect(() => { localStorage.setItem('projectradar-locale', locale) }, [locale])
  useEffect(() => { localStorage.setItem('projectradar-theme', theme) }, [theme])
  const filtered = useMemo(() => repositories.filter(r => (filter === 'All' || (filter === 'Private' ? r.private : !r.private)) && (r.full_name + (r.description ?? '') + (r.language ?? '')).toLowerCase().includes(query.toLowerCase())), [repositories, filter, query])
  const visibleRepositories = repositoriesExpanded ? filtered : filtered.slice(0, 10)
  const matchesQuery = (value: string) => !query.trim() || value.toLowerCase().includes(query.trim().toLowerCase())
  const visibleRuns = workflowRuns.filter(run => matchesQuery([run.name, run.display_title, run.head_branch, run.conclusion].join(' ')))
  const visiblePullRequests = pullRequests.filter(pr => matchesQuery([pr.title, pr.user.login, pr.number, pr.state].join(' ')))
  const visibleDeployments = deployments.filter(item => matchesQuery([item.environment, item.task, item.sha, item.latest_status?.state].join(' ')))
  const visibleCommits = commits.filter(commit => matchesQuery([commit.message, commit.author, commit.sha].join(' ')))
  const nav = [
    { label: t.workspace, items: [{ id: 'overview', label: t.overview, icon: LayoutDashboard }, { id: 'repositories', label: t.repositories, icon: Boxes }, { id: 'pullRequests', label: t.pullRequests, icon: GitPullRequest }] },
    { label: t.monitoring, items: [{ id: 'workflows', label: t.workflows, icon: Workflow }, { id: 'deployments', label: t.deployments, icon: Cloud }, { id: 'activity', label: t.activity, icon: Activity }, { id: 'reports', label: t.reports, icon: ShieldCheck }] },
  ]
  const title = active === 'overview' ? t.overview : active === 'repositories' ? t.repositories : active === 'workflows' ? t.workflows : active === 'deployments' ? t.deployments : active === 'pullRequests' ? t.pullRequests : active === 'activity' ? t.activity : active === 'reports' ? t.reports : t.settings
  const showNotice = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(''), 2600) }
  const loadRepositories = async () => {
    setRepoLoading(true)
    setApiError('')
    try {
      const response = await fetch('/api/github/repos', { credentials: 'same-origin' })
      if (!response.ok) throw new Error(response.status === 401 ? 'unauthenticated' : 'github_api_error')
      const data = await response.json() as { repositories: GithubRepository[] }
      setRepositories(data.repositories)
      setSelectedRepo(current => data.repositories.some(repo => repo.full_name === current) ? current : data.repositories[0]?.full_name || '')
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthenticated') setGithubUser(null)
      setApiError(error instanceof Error && error.message === 'unauthenticated' ? 'unauthenticated' : 'load_failed')
    } finally {
      setRepoLoading(false)
    }
  }
  const refreshDashboard = () => {
    void loadRepositories()
    setMonitorRefresh(value => value + 1)
  }
  useEffect(() => {
    if (!selectedRepo) {
      setWorkflowRuns([])
      setPullRequests([])
      setDeployments([])
      setCommits([])
      setHealthSummary(null)
      setDeploymentsToday({ count: 0, complete: true })
      return
    }
    let cancelled = false
    setMonitorLoading(true)
    setMonitorError('')
    setWorkflowRuns([])
    setPullRequests([])
    setDeployments([])
    setCommits([])
    setHealthSummary(null)
    setDeploymentsToday({ count: 0, complete: true })
    const now = new Date()
    const since = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
    const query = '?repo=' + encodeURIComponent(selectedRepo) + '&since=' + encodeURIComponent(since)
    Promise.all([
      fetch('/api/github/workflows' + query).then(async r => { if (!r.ok) throw new Error('workflows'); return r.json() as Promise<{ runs: WorkflowRun[] }> }),
      fetch('/api/github/pulls' + query).then(async r => { if (!r.ok) throw new Error('pulls'); return r.json() as Promise<{ pull_requests: PullRequest[] }> }),
      fetch('/api/github/deployments' + query).then(async r => { if (!r.ok) throw new Error('deployments'); return r.json() as Promise<{ deployments: Deployment[]; today_count: number; today_complete: boolean }> }),
      fetch('/api/github/activity' + query).then(async r => { if (!r.ok) throw new Error('activity'); return r.json() as Promise<{ commits: Commit[] }> }),
      fetch('/api/github/health').then(async r => { if (!r.ok) throw new Error('health'); return r.json() as Promise<HealthSummary> }).catch(() => null),
    ]).then(([w, p, d, a, h]) => {
      if (cancelled) return
      setWorkflowRuns(w.runs ?? [])
      setPullRequests(p.pull_requests ?? [])
      setDeployments(d.deployments ?? [])
      setDeploymentsToday({ count: d.today_count ?? 0, complete: d.today_complete ?? false })
      setCommits(a.commits ?? [])
      setHealthSummary(h)
    }).catch(() => { if (!cancelled) setMonitorError('Some GitHub data could not be loaded. Check App permissions and try again.') })
      .finally(() => { if (!cancelled) setMonitorLoading(false) })
    return () => { cancelled = true }
  }, [selectedRepo, monitorRefresh])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const result = params.get('github')
    if (result) {
      const messages: Record<string, string> = {
        connected: 'GitHub connected successfully.',
        state_error: 'GitHub sign-in state check failed. Please try again.',
        installation_failed: 'GitHub installation was not completed. Please try again.',
        installation_not_accessible: 'This GitHub installation is not accessible to the authorized account. Check the selected account and try again.',
        authorization_failed: 'GitHub authorization failed.',
      }
      showNotice(messages[result] ?? 'GitHub connection returned an unexpected result.')
      window.history.replaceState({}, '', window.location.pathname)
    }
    fetch('/api/auth/session', { credentials: 'same-origin' })
      .then(async response => {
        if (!response.ok) throw new Error('session_failed')
        return response.json() as Promise<{ authenticated: boolean; user?: GithubUser }>
      })
      .then(data => {
        if (data.authenticated && data.user) {
          setGithubUser(data.user)
          return loadRepositories()
        }
      })
      .catch(() => setApiError('api_unavailable'))
      .finally(() => setAuthLoading(false))
  }, [])
  const connectGithub = () => { window.location.assign('/api/auth/github/start') }
  const disconnectGithub = async () => {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
      if (!response.ok) throw new Error('disconnect_failed')
      const result = await response.json() as { revoked?: boolean }
      setGithubUser(null)
      setRepositories([])
      setSelectedRepo('')
      setWorkflowRuns([])
      setPullRequests([])
      setDeployments([])
      setCommits([])
      setHealthSummary(null)
      setDeploymentsToday({ count: 0, complete: true })
      setDisconnectConfirm(false)
      setMonitorError('')
      setApiError('')
      showNotice(result.revoked
        ? (fa ? 'اتصال و مجوز GitHub لغو شد.' : 'GitHub disconnected and authorization revoked.')
        : (fa ? 'نشست محلی پاک شد؛ لغو مجوز GitHub تأیید نشد. دسترسی برنامه را از تنظیمات GitHub هم لغو کن.' : 'Local session cleared, but GitHub revocation was not confirmed. Revoke the app access in GitHub settings too.'))
    } catch {
      setDisconnectConfirm(false)
      showNotice(fa ? 'قطع اتصال ناموفق بود. دوباره تلاش کن.' : 'Could not disconnect. Please try again.')
    }
  }
  return <div className={`app-shell ${theme}`} dir={fa ? 'rtl' : 'ltr'}>
    <aside className="sidebar">
      <div className="brand"><img className="brand-wordmark" src="/assets/projectradar-wm-mobile.webp" alt="Metiu ProjectRadar" /></div>
      <div className="workspace-switch" aria-label={fa ? 'فضای کاری شخصی' : 'Personal workspace'}><div className="workspace-avatar">P</div><span className="workspace-copy"><b>{fa ? 'فضای کاری شخصی' : 'Personal workspace'}</b><small>{fa ? 'فضای کاری پیش‌فرض' : 'Default workspace'}</small></span></div>
      <div className="nav-groups">{nav.map(group => <div className="nav-group" key={group.label}><div className="nav-label">{group.label}</div>{group.items.map(item => <button key={item.id} className={`nav-item ${active === item.id ? 'active' : ''}`} onClick={() => setActive(item.id)}><item.icon size={17}/><span>{item.label}</span></button>)}</div>)}</div>
      <div className="sidebar-bottom"><button className={`nav-item ${active === 'settings' ? 'active' : ''}`} onClick={() => setActive('settings')}><Settings2 size={17}/><span>{t.settings}</span></button><div className="profile"><button className="profile-avatar profile-trigger" type="button" disabled={!githubUser} aria-label={githubUser ? t.account : (fa ? 'حساب شخصی' : 'Personal account')} aria-haspopup="menu" aria-expanded={profileMenuOpen} onClick={() => setProfileMenuOpen(value => !value)}><span>{githubUser?.login.slice(0, 1).toUpperCase() ?? 'P'}</span>{githubUser?.avatar_url && <img src={githubUser.avatar_url} alt="" onError={event => { event.currentTarget.style.display = 'none' }}/>}</button><div className="profile-copy"><b>{githubUser?.login ?? (fa ? 'حساب شخصی' : 'Personal account')}</b><small>{githubUser ? (fa ? 'GitHub متصل است' : 'GitHub connected') : (fa ? 'GitHub متصل نیست' : 'GitHub not connected')}</small></div>{githubUser && profileMenuOpen && <div className="profile-menu" role="menu"><div className="profile-menu-heading"><img src={githubUser.avatar_url} alt=""/><span><b>{githubUser.name || githubUser.login}</b><small>@{githubUser.login}</small></span></div><a role="menuitem" href={githubUser.html_url} target="_blank" rel="noreferrer" onClick={() => setProfileMenuOpen(false)}>{t.viewProfile}<ExternalLink size={13}/></a><button role="menuitem" className="profile-disconnect" onClick={() => { setProfileMenuOpen(false); setDisconnectConfirm(true) }}><X size={14}/>{t.signOut}</button></div>}</div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><img className="topbar-brand" src="/assets/projectradar-wm-mobile.webp" alt="Metiu ProjectRadar" /><div className="breadcrumbs"><span>{t.command}</span><span className="crumb-slash">/</span><b>{title}</b></div><div className="top-actions"><label className="search-box"><Search size={15}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder={t.search}/><kbd>⌘ K</kbd></label><button className={`icon-btn ${notificationsOpen ? 'active' : ''}`} aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen(value => !value)}><Bell size={17}/>{workflowRuns.some(run => run.conclusion === 'failure') && <i className="notification-dot"/>}</button><span className="top-divider"/><button className="icon-btn" aria-label="Toggle theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}</button><button className="locale-btn" onClick={() => setLocale(fa ? 'en' : 'fa')}><Languages size={16}/>{fa ? 'EN' : 'فا'}</button></div></header>
      <div className="content">
        <div className="page-heading"><div><div className="eyebrow"><span className="live-dot"/> {githubUser ? (fa ? 'اتصال GitHub برقرار است' : 'GitHub connected') : (fa ? 'اتصال GitHub برقرار نیست' : 'GitHub not connected')}</div><h1>{active === 'overview' ? t.greeting : title}</h1><p>{active === 'overview' ? t.subtitle : fa ? 'وضعیت و جزئیات پروژه‌ها را مدیریت و بررسی کن.' : 'Monitor and manage your engineering workspace.'}</p></div><div className="heading-actions"><span className="demo-tag"><CircleDot size={11}/>{githubUser ? t.liveRepos : t.demo}</span>{githubUser && repositories.length > 0 && <select aria-label="Monitored repository" className="repo-select" value={selectedRepo} onChange={e => setSelectedRepo(e.target.value)}>{repositories.map(repo => <option key={repo.id} value={repo.full_name}>{repo.full_name}</option>)}</select>}{githubUser ? <button className="primary-btn" onClick={refreshDashboard} disabled={repoLoading}><RefreshCw size={15}/>{repoLoading ? '…' : t.refresh}</button> : <button className="primary-btn" onClick={connectGithub} disabled={authLoading}><Github size={15}/>{authLoading ? '…' : t.connectGithub}</button>}</div></div>
        {active === 'overview' || active === 'repositories' ? <>
          <section className="stats-grid">
            <Stat icon={Boxes} label={t.totalRepos} value={githubUser ? String(repositories.length) : '—'} change={githubUser ? '' : '—'} trend="up" detail={githubUser ? (fa ? 'مخازن قابل دسترسی' : 'Accessible repositories') : (fa ? 'پس از اتصال GitHub' : 'Connect GitHub to load')}/>
            <Stat icon={ShieldCheck} label={t.healthy} value={healthSummary ? String(healthSummary.healthy) : '—'} change="" trend="up" detail={healthSummary ? (fa ? `${healthSummary.healthy} از ${healthSummary.total} مخزن؛ ${healthSummary.unknown} نامشخص` : `${healthSummary.healthy} of ${healthSummary.total} repositories; ${healthSummary.unknown} unknown`) : (fa ? 'وضعیت سلامت مخازن در دسترس نیست' : 'Repository health unavailable')} accent="green"/>
            <Stat icon={AlertTriangle} label={t.failing} value={String(workflowRuns.filter(run => run.conclusion === 'failure').length)} change="" trend="down" detail={fa ? 'اجرای ناموفق اخیر' : 'Recent failed workflow runs'} accent="red"/>
            <Stat icon={Cloud} label={t.deploymentsToday} value={`${deploymentsToday.complete ? '' : '≥'}${deploymentsToday.count}`} change="" trend="up" detail={fa ? `امروز در مخزن انتخاب‌شده${deploymentsToday.complete ? '' : '؛ داده ناقص'}` : `Today in selected repository${deploymentsToday.complete ? '' : '; partial data'}`} accent="blue"/>
          </section>
          <div className="section-grid">
            <section className="panel project-panel"><div className="panel-header"><div><h2>{t.projectHealth}</h2><p>{githubUser ? (fa ? `${repositories.length} مخزن در دسترس` : `${repositories.length} accessible repositories`) : (fa ? 'برای نمایش مخازن GitHub را متصل کن' : 'Connect GitHub to load repositories')}</p></div><button className="text-link" onClick={() => setActive('repositories')}>{t.viewAll}<ArrowUpRight size={14}/></button></div>
              <div className="repo-filters"><div className="filter-tabs">{['All', 'Private', 'Public'].map(f => <button key={f} onClick={() => setFilter(f)} className={filter === f ? 'selected' : ''}>{f === 'All' ? t.all : f === 'Private' ? t.private : t.public}</button>)}</div><button className="filter-icon" onClick={() => setFilter('All')} aria-label="Reset filters"><ListFilter size={15}/></button></div>
              <div className="repo-table"><div className="table-head"><span>{t.repo}</span><span>{t.status}</span><span>{t.lastUpdated}</span></div>{visibleRepositories.map(repo => <div className="repo-row" key={repo.id}><div className="repo-name"><div className="repo-icon"><Github size={16}/></div><div><b><a href={repo.html_url} target="_blank" rel="noreferrer">{repo.full_name}</a></b><small>{repo.language ?? (fa ? 'بدون زبان مشخص' : 'No language')} <span>·</span> {repo.default_branch}</small></div></div><div><StatusPill status={repo.private ? 'Private' : 'Public'} fa={fa}/></div><span className="updated">{new Date(repo.updated_at).toLocaleDateString(fa ? 'fa-IR' : 'en-US')}</span></div>)}{filtered.length === 0 && <div className="empty-state">{apiError === 'unauthenticated' ? (fa ? 'ابتدا GitHub را متصل کن.' : 'Connect GitHub to see your repositories.') : apiError ? (fa ? 'دریافت مخازن ناموفق بود. دوباره تلاش کن.' : 'Could not load repositories. Please retry.') : githubUser ? t.noResults : (fa ? 'برای مشاهده مخازن، GitHub را متصل کن.' : 'Connect GitHub to display your repositories.')}</div>}</div>
              <div className="panel-footer"><span>{githubUser ? (fa ? `نمایش ${visibleRepositories.length} از ${filtered.length} مخزن` : `Showing ${visibleRepositories.length} of ${filtered.length} repositories`) : (fa ? 'داده زنده هنوز متصل نیست' : 'Live repository data not connected')}</span>{githubUser && filtered.length > 10 && <button onClick={() => setRepositoriesExpanded(value => !value)}>{repositoriesExpanded ? (fa ? 'نمایش کمتر' : 'Show less') : (fa ? `نمایش همه ${filtered.length} مخزن` : `Show all ${filtered.length} repositories`)}{repositoriesExpanded ? <ArrowUpRight size={13}/> : <ArrowDownRight size={13}/>}</button>}</div>
            </section>
            <section className="panel runs-panel"><div className="panel-header"><div><h2>{t.recentRuns}</h2><p>{selectedRepo || (fa ? 'یک مخزن را انتخاب کن' : 'Select a repository')}</p></div><button className="icon-btn subtle" onClick={() => setMonitorRefresh(value => value + 1)} aria-label="Refresh"><RefreshCw size={15}/></button></div><div className="run-list">{monitorLoading ? <div className="empty-state">Loading GitHub Actions…</div> : visibleRuns.slice(0,5).map(run => <div className="run-item" key={run.id}><div className={`run-icon ${run.conclusion === 'failure' ? 'failed' : (run.conclusion ?? run.status).toLowerCase()}`}>{run.conclusion === 'success' ? <Check size={15}/> : run.conclusion === 'failure' ? <X size={15}/> : <RefreshCw size={15}/>}</div><div className="run-info"><b><a href={run.html_url} target="_blank" rel="noreferrer">{run.name}</a></b><small>{run.display_title ?? run.head_branch} <span>·</span> <GitBranch size={11}/>{run.head_branch}</small><div className="run-meta"><span><Clock3 size={11}/>{new Date(run.created_at).toLocaleString(fa ? 'fa-IR' : 'en-US')}</span><span>{run.conclusion ?? run.status}</span></div></div><StatusPill status={run.conclusion ?? run.status} fa={fa}/></div>)}{!monitorLoading && visibleRuns.length===0 && <div className="empty-state">{query ? (fa ? 'نتیجه‌ای برای جست‌وجو پیدا نشد.' : 'No matching workflow runs.') : (fa ? 'برای این مخزن اجرای Actions پیدا نشد.' : 'No workflow runs found for this repository.')}</div>}</div><div className="panel-footer"><span>{workflowRuns.length} {fa ? 'اجرای اخیر' : 'recent runs'}</span><button onClick={() => setActive('workflows')}>{t.seeWorkflows}<ArrowUpRight size={13}/></button></div></section>
          </div>
          <section className="panel activity-panel"><div className="panel-header"><div><h2>{t.latestActivity}</h2><p>{selectedRepo || 'GitHub commits'}</p></div><button className="text-link" onClick={() => setActive('activity')}>{t.viewAll}<ArrowUpRight size={14}/></button></div><div className="activity-list">{visibleCommits.slice(0,5).map(commit => <div className="activity-item" key={commit.sha}><div className="activity-icon commit"><GitCommitHorizontal size={16}/></div><div className="activity-copy"><b><a href={commit.html_url} target="_blank" rel="noreferrer">{commit.message.split('\n')[0]}</a></b><small>{commit.author} · {commit.sha.slice(0,7)}</small></div><time>{commit.date ? new Date(commit.date).toLocaleString(fa ? 'fa-IR' : 'en-US') : ''}</time></div>)}{!monitorLoading && visibleCommits.length===0 && <div className="empty-state">{query ? (fa ? 'نتیجه‌ای برای جست‌وجو پیدا نشد.' : 'No matching commits.') : (fa ? 'فعالیتی برای نمایش وجود ندارد.' : 'No recent commits found.')}</div>}</div></section>
        </> : <section className="panel placeholder-panel"><div className="panel-header"><div><h2>{title}</h2><p>{selectedRepo || (fa ? 'مخزنی انتخاب نشده' : 'No repository selected')}</p></div></div>{!githubUser && active !== 'settings' ? <div className="empty-state">{fa ? 'ابتدا GitHub را متصل کن.' : 'Connect GitHub to load live data.'}</div> : active === 'settings' ? <div className="settings-content"><div className="settings-row"><div><b>{fa ? 'ظاهر برنامه' : 'Appearance'}</b><small>{fa ? 'تم روشن یا تاریک' : 'Choose light or dark theme'}</small></div><button className="secondary-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? (fa ? 'حالت روشن' : 'Light mode') : (fa ? 'حالت تاریک' : 'Dark mode')}</button></div><div className="settings-row"><div><b>{fa ? 'زبان' : 'Language'}</b><small>{fa ? 'زبان رابط کاربری' : 'Interface language'}</small></div><button className="secondary-btn" onClick={() => setLocale(fa ? 'en' : 'fa')}>{fa ? 'English' : 'فارسی'}</button></div><div className="settings-row"><div><b>{fa ? 'حساب GitHub' : 'GitHub account'}</b><small>{githubUser?.login ?? (fa ? 'متصل نیست' : 'Not connected')}</small></div>{githubUser && <button className="secondary-btn danger-btn" onClick={() => setDisconnectConfirm(true)}>{fa ? 'قطع اتصال…' : 'Disconnect…'}</button>}</div></div> : !selectedRepo ? <div className="empty-state">{fa ? 'ابتدا یک مخزن انتخاب کن.' : 'Select a repository first.'}</div> : monitorLoading ? <div className="empty-state">Loading…</div> : monitorError ? <div className="empty-state">{monitorError}</div> : active === 'workflows' ? <div className="run-list">{visibleRuns.map(run => <div className="run-item" key={run.id}><div className={`run-icon ${(run.conclusion ?? run.status).toLowerCase()}`}>{run.conclusion === 'success' ? <Check size={15}/> : run.conclusion === 'failure' ? <X size={15}/> : <RefreshCw size={15}/>}</div><div className="run-info"><b><a href={run.html_url} target="_blank" rel="noreferrer">{run.name}</a></b><small>{run.head_branch} · {new Date(run.created_at).toLocaleString()}</small></div><StatusPill status={run.conclusion ?? run.status} fa={fa}/></div>)}{visibleRuns.length===0 && <div className="empty-state">{query ? 'No matching workflow runs.' : 'No workflow runs.'}</div>}</div> : active === 'pullRequests' ? <div className="activity-list">{visiblePullRequests.map(pr => <div className="activity-item" key={pr.number}><div className="activity-icon blue"><GitPullRequest size={16}/></div><div className="activity-copy"><b><a href={pr.html_url} target="_blank" rel="noreferrer">#{pr.number} {pr.title}</a></b><small>{pr.user.login} · {pr.draft ? 'Draft' : pr.state}</small></div><time>{new Date(pr.updated_at).toLocaleDateString()}</time></div>)}{visiblePullRequests.length===0 && <div className="empty-state">{query ? 'No matching pull requests.' : 'No pull requests.'}</div>}</div> : active === 'deployments' ? <div className="activity-list">{visibleDeployments.map(deployment => <div className="activity-item" key={deployment.id}><div className="activity-icon green"><Cloud size={16}/></div><div className="activity-copy"><b>{deployment.environment} · {deployment.task}</b><small>{deployment.sha.slice(0,7)} · {deployment.latest_status?.state ?? 'No status reported'}</small></div><time>{new Date(deployment.created_at).toLocaleDateString()}</time></div>)}{visibleDeployments.length===0 && <div className="empty-state">{query ? 'No matching deployments.' : 'No deployments.'}</div>}</div> : active === 'activity' ? <div className="activity-list">{visibleCommits.map(commit => <div className="activity-item" key={commit.sha}><div className="activity-icon commit"><GitCommitHorizontal size={16}/></div><div className="activity-copy"><b><a href={commit.html_url} target="_blank" rel="noreferrer">{commit.message.split('\n')[0]}</a></b><small>{commit.author} · {commit.sha.slice(0,7)}</small></div><time>{commit.date ? new Date(commit.date).toLocaleDateString() : ''}</time></div>)}{visibleCommits.length===0 && <div className="empty-state">{query ? 'No matching commits.' : 'No recent commits.'}</div>}</div> : active === 'reports' ? <div className="activity-list">
            <div className="activity-item"><div className="activity-icon green"><ShieldCheck size={16}/></div><div className="activity-copy"><b>{healthSummary?.healthy ?? 0} healthy repositories</b><small>{healthSummary?.total ?? 0} installed repositories checked; {healthSummary?.unknown ?? 0} unknown (no conclusive latest run or unavailable)</small></div></div>
            <div className="activity-item"><div className="activity-icon red"><AlertTriangle size={16}/></div><div className="activity-copy"><b>{healthSummary?.failing ?? 0} repositories with a failing latest run</b><small>Health is based on each repository's latest GitHub Actions run</small></div></div>
            {healthSummary?.repositories.filter(repo => repo.status === 'failing').map(repo => <div className="activity-item" key={repo.full_name}><div className="activity-icon red"><AlertTriangle size={16}/></div><div className="activity-copy"><b>{repo.full_name}</b><small>{repo.latest_run?.html_url ? <a href={repo.latest_run.html_url} target="_blank" rel="noreferrer">{repo.latest_run.name ?? 'Latest failed workflow'}</a> : 'Latest workflow run failed'}</small></div></div>)}
            {healthSummary?.repositories.filter(repo => repo.status === 'unknown').map(repo => <div className="activity-item" key={repo.full_name}><div className="activity-icon blue"><CircleDot size={16}/></div><div className="activity-copy"><b>{repo.full_name}</b><small>No conclusive latest run or GitHub did not return its status</small></div></div>)}
            <div className="activity-item"><div className="activity-icon blue"><Workflow size={16}/></div><div className="activity-copy"><b>{workflowRuns.filter(run => run.conclusion==='success').length} successful / {workflowRuns.filter(run => run.conclusion==='failure').length} failed recent runs</b><small>Selected repository; {workflowRuns.length} runs returned by GitHub</small></div></div>
            <div className="activity-item"><div className="activity-icon blue"><Cloud size={16}/></div><div className="activity-copy"><b>{deploymentsToday.count} deployments today{deploymentsToday.complete ? '' : ' (at least)'}</b><small>Selected repository, using the browser's local day boundary</small></div></div>
            <div className="activity-item"><div className="activity-icon violet"><GitPullRequest size={16}/></div><div className="activity-copy"><b>{pullRequests.filter(pr => pr.state === 'open').length} open pull requests</b><small>From the latest pull requests returned by GitHub</small></div></div>
          </div> : <div className="empty-state">Select a section.</div>}</section>}
        <footer className="page-footer"><span>PROJECTRADAR <b>·</b> v0.1.0</span><span><span className="footer-status"/> {githubUser ? (fa ? 'مخازن از GitHub' : 'Repositories from GitHub') : (fa ? 'بدون اتصال GitHub' : 'GitHub not connected')} <span className="footer-sep">·</span><a href="https://github.com/MehdiAnti/ProjectRadar" target="_blank" rel="noreferrer">GitHub <ExternalLink size={11}/></a></span></footer>
      </div>
    </main>
    {notificationsOpen && <div className="notifications-panel"><div className="notification-header"><b>{fa ? 'هشدارهای اخیر' : 'Recent alerts'}</b><button onClick={() => setNotificationsOpen(false)} aria-label={fa ? 'بستن' : 'Close'}><X size={14}/></button></div>{workflowRuns.filter(run => run.conclusion === 'failure').length ? workflowRuns.filter(run => run.conclusion === 'failure').slice(0,5).map(run => <a key={run.id} href={run.html_url} target="_blank" rel="noreferrer" className="notification-item"><AlertTriangle size={15}/><span><b>{run.name}</b><small>{run.head_branch} · {new Date(run.created_at).toLocaleString(fa ? 'fa-IR' : 'en-US')}</small></span></a>) : <div className="empty-state">{fa ? 'در اجراهای اخیر Workflow خطای ناموفقی ثبت نشده است.' : 'No failed workflow runs in the recent results.'}</div>}<small className="notification-footnote">{fa ? 'این هشدارها از داده زنده GitHub ساخته می‌شوند و تاریخچه دائمی ندارند.' : 'Alerts are derived from live GitHub results; they are not stored.'}</small></div>}
    {disconnectConfirm && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDisconnectConfirm(false) }}><section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="disconnect-title"><div className="confirm-icon"><AlertTriangle size={20}/></div><h2 id="disconnect-title">{fa ? 'قطع اتصال GitHub؟' : 'Disconnect GitHub?'}</h2><p>{fa ? 'نشست برنامه پاک می‌شود و تلاش می‌کنیم مجوز دسترسی GitHub را هم لغو کنیم. برای حذف کامل، ProjectRadar را از Installed GitHub Apps حذف نصب کن و در Authorized GitHub Apps هم بررسی کن که مجوزی باقی نمانده باشد؛ اگر هنوز نمایش داده می‌شود، آن را لغو کن.' : 'This clears the app session and attempts to revoke its GitHub authorization. For complete removal, uninstall ProjectRadar under Installed GitHub Apps, then check Authorized GitHub Apps and revoke it if it is still listed.'}</p><div className="disconnect-settings-links"><a href="https://github.com/settings/installations" target="_blank" rel="noreferrer">{fa ? 'برنامه‌های نصب‌شده (Installed GitHub Apps)' : 'Installed GitHub Apps'}</a><a href="https://github.com/settings/apps/authorizations" target="_blank" rel="noreferrer">{fa ? 'مجوزهای برنامه (Authorized GitHub Apps)' : 'Authorized GitHub Apps'}</a></div><div className="confirm-actions"><button className="secondary-btn" onClick={() => setDisconnectConfirm(false)}>{fa ? 'انصراف' : 'Cancel'}</button><button className="secondary-btn danger-btn" onClick={disconnectGithub}>{fa ? 'بله، قطع اتصال' : 'Disconnect'}</button></div></section></div>}
    {notice && <div className="toast"><Check size={16}/>{notice}<button onClick={() => setNotice('')}><X size={14}/></button></div>}
  </div>
}
function Stat({ icon: Icon, label, value, change, trend, detail, accent = 'violet' }: { icon: typeof Boxes; label: string; value: string; change: string; trend: string; detail: string; accent?: string }) {
  return <div className="stat-card"><div className="stat-top"><div className={`stat-icon ${accent}`}><Icon size={17}/></div>{change !== '—' && change !== '' && <span className={`stat-change ${trend}`}>{trend === 'up' ? <ArrowUpRight size={12}/> : <ArrowDownRight size={12}/>} {change}</span>}</div><div className="stat-value">{value}</div><div className="stat-label">{label}</div><div className="stat-detail">{detail}</div></div>
}
export default App