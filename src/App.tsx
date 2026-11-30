import { useMemo, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, Boxes, Check, ChevronDown,
  CircleHelp, Clock3, Cloud, Code2, Command, GitBranch, GitCommitHorizontal,
  GitPullRequest, LayoutDashboard, ListFilter, Moon, MoreHorizontal, Plus,
  RefreshCw, Search, Settings2, ShieldCheck, Sun, Terminal, Workflow, X,
  Zap, Languages, Github, ExternalLink, CircleDot, AlertTriangle,
} from 'lucide-react'

type Locale = 'en' | 'fa'
type Status = 'Healthy' | 'Attention' | 'Failed' | 'Running'
type Repo = { name: string; description: string; language: string; color: string; status: Status; updated: string; branch: string; stars: number }
const repos: Repo[] = [
  { name: 'commerce-api', description: 'Core commerce services and integrations', language: 'TypeScript', color: '#3178c6', status: 'Healthy', updated: '8 min ago', branch: 'main', stars: 24 },
  { name: 'customer-portal', description: 'Customer dashboard and account experience', language: 'React', color: '#61dafb', status: 'Attention', updated: '23 min ago', branch: 'main', stars: 18 },
  { name: 'infra-config', description: 'Infrastructure as code and deployment config', language: 'Terraform', color: '#8b5cf6', status: 'Healthy', updated: '1 hour ago', branch: 'production', stars: 9 },
  { name: 'mobile-app', description: 'Cross-platform mobile application', language: 'Dart', color: '#22b8cf', status: 'Failed', updated: '3 hours ago', branch: 'develop', stars: 42 },
]
const runs = [
  { name: 'Build & test', repo: 'commerce-api', branch: 'main', time: '4 min ago', status: 'Success', duration: '2m 14s' },
  { name: 'Deploy preview', repo: 'customer-portal', branch: 'feat/new-nav', time: '18 min ago', status: 'Running', duration: '1m 02s' },
  { name: 'CI pipeline', repo: 'mobile-app', branch: 'develop', time: '42 min ago', status: 'Failed', duration: '0m 38s' },
]
const activity = [
  { icon: GitCommitHorizontal, title: 'Pushed 3 commits to main', detail: 'commerce-api · by mehdi', time: '8m', tone: 'violet' },
  { icon: GitPullRequest, title: 'Pull request #128 opened', detail: 'customer-portal · feat/new-nav', time: '24m', tone: 'blue' },
  { icon: Cloud, title: 'Production deployment succeeded', detail: 'infra-config · Cloudflare Pages', time: '1h', tone: 'green' },
]
const copy = {
  en: {
    overview: 'Overview', repositories: 'Repositories', workflows: 'Workflows', deployments: 'Deployments', pullRequests: 'Pull requests', activity: 'Activity', reports: 'Health reports', settings: 'Settings',
    workspace: 'WORKSPACE', monitoring: 'MONITORING', command: 'COMMAND CENTER', greeting: 'Good morning, Mehdi', subtitle: "Here's what's happening across your projects today.", addRepo: 'Add repository', allProjects: 'All projects', totalRepos: 'Total repositories', healthy: 'Healthy projects', failing: 'Failing workflows', deploymentsToday: 'Deployments today', fromLastWeek: 'vs. last week', projectHealth: 'Project health', viewAll: 'View all', recentRuns: 'Recent workflow runs', seeWorkflows: 'All workflows', latestActivity: 'Latest activity', connected: 'All systems operational', repo: 'Repository', status: 'Status', lastUpdated: 'Last updated', language: 'Language', search: 'Search anything...', all: 'All', success: 'Success', failed: 'Failed', running: 'Running', attention: 'Attention', healthyStatus: 'Healthy', failedStatus: 'Failed', runningStatus: 'Running', attentionStatus: 'Attention', light: 'Light mode', dark: 'Dark mode', english: 'English', persian: 'فارسی', noResults: 'No repositories match your search.', demo: 'DEMO DATA', overviewNav: 'Overview',
  },
  fa: {
    overview: 'نمای کلی', repositories: 'مخازن', workflows: 'گردش‌کارها', deployments: 'استقرارها', pullRequests: 'درخواست‌های ادغام', activity: 'فعالیت‌ها', reports: 'گزارش سلامت', settings: 'تنظیمات',
    workspace: 'فضای کاری', monitoring: 'پایش', command: 'مرکز فرماندهی', greeting: 'صبح بخیر، مهدی', subtitle: 'آخرین وضعیت پروژه‌هایت را در یک نگاه ببین.', addRepo: 'افزودن مخزن', allProjects: 'همه پروژه‌ها', totalRepos: 'کل مخازن', healthy: 'پروژه‌های سالم', failing: 'گردش‌کارهای ناموفق', deploymentsToday: 'استقرارهای امروز', fromLastWeek: 'نسبت به هفته قبل', projectHealth: 'سلامت پروژه‌ها', viewAll: 'مشاهده همه', recentRuns: 'آخرین اجرای گردش‌کارها', seeWorkflows: 'همه گردش‌کارها', latestActivity: 'آخرین فعالیت‌ها', connected: 'همه سامانه‌ها عملیاتی هستند', repo: 'مخزن', status: 'وضعیت', lastUpdated: 'آخرین به‌روزرسانی', language: 'زبان', search: 'جست‌وجو...', all: 'همه', success: 'موفق', failed: 'ناموفق', running: 'در حال اجرا', attention: 'نیازمند بررسی', healthyStatus: 'سالم', failedStatus: 'ناموفق', runningStatus: 'در حال اجرا', attentionStatus: 'نیازمند بررسی', light: 'حالت روشن', dark: 'حالت تاریک', english: 'English', persian: 'فارسی', noResults: 'مخزنی با این جست‌وجو پیدا نشد.', demo: 'داده نمایشی', overviewNav: 'نمای کلی',
  },
}
function StatusPill({ status, fa }: { status: string; fa: boolean }) {
  const cls = status.toLowerCase()
  const labels: Record<string, string> = fa ? { healthy: 'سالم', attention: 'نیازمند بررسی', failed: 'ناموفق', running: 'در حال اجرا', success: 'موفق' } : {}
  return <span className={`status-pill ${cls}`}><i />{labels[cls] || status}</span>
}
function App() {
  const [locale, setLocale] = useState<Locale>('en')
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [active, setActive] = useState('overview')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [notice, setNotice] = useState('')
  const t = copy[locale]
  const fa = locale === 'fa'
  const filtered = useMemo(() => repos.filter(r => (filter === 'All' || r.status === filter) && (r.name + r.description).toLowerCase().includes(query.toLowerCase())), [filter, query])
  const nav = [
    { label: t.workspace, items: [{ id: 'overview', label: t.overview, icon: LayoutDashboard }, { id: 'repositories', label: t.repositories, icon: Boxes }, { id: 'pullRequests', label: t.pullRequests, icon: GitPullRequest }] },
    { label: t.monitoring, items: [{ id: 'workflows', label: t.workflows, icon: Workflow, count: '2' }, { id: 'deployments', label: t.deployments, icon: Cloud }, { id: 'activity', label: t.activity, icon: Activity }, { id: 'reports', label: t.reports, icon: ShieldCheck }] },
  ]
  const title = active === 'overview' ? t.overview : active === 'repositories' ? t.repositories : active === 'workflows' ? t.workflows : active === 'deployments' ? t.deployments : active === 'pullRequests' ? t.pullRequests : active === 'activity' ? t.activity : active === 'reports' ? t.reports : t.settings
  const showNotice = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(''), 2600) }
  return <div className={`app-shell ${theme}`} dir={fa ? 'rtl' : 'ltr'}>
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Activity size={19} strokeWidth={2.5}/></div><span>project<span className="brand-light">radar</span></span><span className="brand-version">BETA</span></div>
      <button className="workspace-switch"><div className="workspace-avatar">M</div><span className="workspace-copy"><b>Mehdi's workspace</b><small>Personal workspace</small></span><ChevronDown size={15}/></button>
      <div className="nav-groups">{nav.map(group => <div className="nav-group" key={group.label}><div className="nav-label">{group.label}</div>{group.items.map(item => <button key={item.id} className={`nav-item ${active === item.id ? 'active' : ''}`} onClick={() => setActive(item.id)}><item.icon size={17}/><span>{item.label}</span>{item.count && <em>{item.count}</em>}</button>)}</div>)}</div>
      <div className="sidebar-bottom"><div className="usage-card"><div className="usage-top"><span>MONITORING USAGE</span><span>4 / 10</span></div><div className="usage-track"><i/></div><p>You're monitoring 4 repositories</p><button onClick={() => showNotice('Plan management will be available soon.')}>Manage plan <ArrowUpRight size={13}/></button></div><button className={`nav-item ${active === 'settings' ? 'active' : ''}`} onClick={() => setActive('settings')}><Settings2 size={17}/><span>{t.settings}</span></button><div className="profile"><div className="profile-avatar">M</div><div><b>Mehdi Anti</b><small>Free plan</small></div><MoreHorizontal size={18}/></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="breadcrumbs"><span>{t.command}</span><span className="crumb-slash">/</span><b>{title}</b></div><div className="top-actions"><label className="search-box"><Search size={15}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder={t.search}/><kbd>⌘ K</kbd></label><button className="icon-btn" aria-label="Notifications" onClick={() => showNotice('You are all caught up!')}><Bell size={17}/><i className="notification-dot"/></button><span className="top-divider"/><button className="icon-btn" aria-label="Toggle theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}</button><button className="locale-btn" onClick={() => setLocale(fa ? 'en' : 'fa')}><Languages size={16}/>{fa ? 'EN' : 'فا'}</button></div></header>
      <div className="content">
        <div className="page-heading"><div><div className="eyebrow"><span className="live-dot"/> {t.connected}</div><h1>{active === 'overview' ? t.greeting : title}</h1><p>{active === 'overview' ? t.subtitle : fa ? 'وضعیت و جزئیات پروژه‌ها را مدیریت و بررسی کن.' : 'Monitor and manage your engineering workspace.'}</p></div><div className="heading-actions"><span className="demo-tag"><CircleDot size={11}/>{t.demo}</span><button className="primary-btn" onClick={() => showNotice('Repository connection will be enabled in the GitHub integration milestone.')}><Plus size={16}/>{t.addRepo}</button></div></div>
        {active === 'overview' || active === 'reports' ? <>
          <section className="stats-grid">
            <Stat icon={Boxes} label={t.totalRepos} value="12" change="+2" trend="up" detail={t.fromLastWeek}/>
            <Stat icon={ShieldCheck} label={t.healthy} value="9" change="+1" trend="up" detail={t.fromLastWeek} accent="green"/>
            <Stat icon={AlertTriangle} label={t.failing} value="2" change="-1" trend="down" detail={t.fromLastWeek} accent="red"/>
            <Stat icon={Cloud} label={t.deploymentsToday} value="6" change="+3" trend="up" detail={t.fromLastWeek} accent="blue"/>
          </section>
          <div className="section-grid">
            <section className="panel project-panel"><div className="panel-header"><div><h2>{t.projectHealth}</h2><p>4 {fa ? 'مخزن از ۱۲ مخزن' : 'of 12 repositories'}</p></div><button className="text-link" onClick={() => setActive('repositories')}>{t.viewAll}<ArrowUpRight size={14}/></button></div>
              <div className="repo-filters"><div className="filter-tabs">{['All', 'Healthy', 'Attention', 'Failed'].map(f => <button key={f} onClick={() => setFilter(f)} className={filter === f ? 'selected' : ''}>{f === 'All' ? t.all : f === 'Healthy' ? t.healthyStatus : f === 'Attention' ? t.attention : t.failedStatus}</button>)}</div><button className="filter-icon" onClick={() => setFilter('All')} aria-label="Reset filters"><ListFilter size={15}/></button></div>
              <div className="repo-table"><div className="table-head"><span>{t.repo}</span><span>{t.status}</span><span>{t.lastUpdated}</span></div>{filtered.map(repo => <div className="repo-row" key={repo.name}><div className="repo-name"><div className="repo-icon"><Github size={16}/></div><div><b>{repo.name}</b><small><i style={{ background: repo.color }}/>{repo.language} <span>·</span> {repo.branch}</small></div></div><div><StatusPill status={repo.status} fa={fa}/></div><span className="updated">{repo.updated}</span></div>)}{filtered.length === 0 && <div className="empty-state">{t.noResults}</div>}</div>
              <div className="panel-footer"><span>{fa ? 'نمایش ۴ مخزن نمونه' : 'Showing 4 sample repositories'}</span><button onClick={() => setActive('repositories')}>{t.viewAll}<ArrowUpRight size={13}/></button></div>
            </section>
            <section className="panel runs-panel"><div className="panel-header"><div><h2>{t.recentRuns}</h2><p>{fa ? 'فعالیت CI/CD در لحظه' : 'Latest CI/CD pipeline activity'}</p></div><button className="icon-btn subtle" onClick={() => showNotice('Workflow data refreshed (demo).')} aria-label="Refresh"><RefreshCw size={15}/></button></div><div className="run-list">{runs.map((run, i) => <div className="run-item" key={run.name}><div className={`run-icon ${run.status.toLowerCase()}`}>{run.status === 'Success' ? <Check size={15}/> : run.status === 'Failed' ? <X size={15}/> : <RefreshCw size={15}/>}</div><div className="run-info"><b>{run.name}</b><small>{run.repo} <span>·</span> <GitBranch size={11}/>{run.branch}</small><div className="run-meta"><span><Clock3 size={11}/>{run.time}</span><span>{run.duration}</span></div></div><StatusPill status={run.status} fa={fa}/></div>)}</div><div className="panel-footer"><span>{fa ? '۳ اجرای اخیر' : '3 recent runs'}</span><button onClick={() => setActive('workflows')}>{t.seeWorkflows}<ArrowUpRight size={13}/></button></div></section>
          </div>
          <section className="panel activity-panel"><div className="panel-header"><div><h2>{t.latestActivity}</h2><p>{fa ? 'رویدادهای اخیر در فضای کاری' : 'Recent events across your workspace'}</p></div><button className="text-link" onClick={() => setActive('activity')}>{t.viewAll}<ArrowUpRight size={14}/></button></div><div className="activity-list">{activity.map((item, i) => <div className="activity-item" key={item.title}><div className={`activity-icon ${item.tone}`}><item.icon size={16}/></div><div className="activity-copy"><b>{item.title}</b><small>{item.detail}</small></div><time>{item.time}</time></div>)}</div></section>
        </> : <section className="panel placeholder-panel"><div className="placeholder-icon"><Command size={24}/></div><h2>{title}</h2><p>{fa ? 'این بخش در مرحله بعدی توسعه به داده‌های واقعی متصل می‌شود.' : 'This area is ready for the next implementation milestone.'}</p><span className="demo-tag"><Zap size={11}/>COMING NEXT</span></section>}
        <footer className="page-footer"><span>PROJECTRADAR <b>·</b> v0.1.0</span><span><span className="footer-status"/> {fa ? 'همگام‌سازی نمایشی' : 'Demo environment'} <span className="footer-sep">·</span><a href="https://github.com/MehdiAnti/ProjectRadar" target="_blank" rel="noreferrer">GitHub <ExternalLink size={11}/></a></span></footer>
      </div>
    </main>
    {notice && <div className="toast"><Check size={16}/>{notice}<button onClick={() => setNotice('')}><X size={14}/></button></div>}
  </div>
}
function Stat({ icon: Icon, label, value, change, trend, detail, accent = 'violet' }: { icon: typeof Boxes; label: string; value: string; change: string; trend: string; detail: string; accent?: string }) {
  return <div className="stat-card"><div className="stat-top"><div className={`stat-icon ${accent}`}><Icon size={17}/></div><span className={`stat-change ${trend}`}>{trend === 'up' ? <ArrowUpRight size={12}/> : <ArrowDownRight size={12}/>} {change}</span></div><div className="stat-value">{value}</div><div className="stat-label">{label}</div><div className="stat-detail">{detail}</div></div>
}
export default App