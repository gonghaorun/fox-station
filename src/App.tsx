import { lazy, Suspense, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import {
  appearance,
  filing,
  footer,
  header,
  hero,
  site,
  stagePass,
} from './content'
import { AdminUploadPage, ContentZones, CreationPage, callApi } from './zones'
import AmbientField from './components/AmbientField'
import TaglineReveal from './components/TaglineReveal'
import { PointerGlow, SparkBurst } from './components/AmbientDelight'
import { FALLBACK_PHOTOS, discoverPhotos } from './lib/photos'

const AdminPage = lazy(() => import('./admin'))
const MePage = lazy(() => import('./me'))
const StudioPage = lazy(() => import('./studio'))

/** 滚动渐入：元素进入视口后加 is-in，只触发一次；无 JS 时内容照常可见 */
function useRevealOnScroll() {
  useEffect(() => {
    const root = document.documentElement
    root.classList.add('reveal-ready')

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.classList.add('is-in')
          io.unobserve(entry.target)
        }
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.1 },
    )

    const observeAll = () => {
      document.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-in)').forEach((el) => io.observe(el))
    }
    observeAll()

    // 分区内容可能异步渲染，用 rAF 合并后补观察
    let scheduled = false
    const mo = new MutationObserver(() => {
      if (scheduled) return
      scheduled = true
      window.requestAnimationFrame(() => {
        scheduled = false
        observeAll()
      })
    })
    mo.observe(document.body, { childList: true, subtree: true })

    return () => {
      mo.disconnect()
      io.disconnect()
      root.classList.remove('reveal-ready')
    }
  }, [])
}

function useStreamerPhoto(minMs = 7000, maxMs = 15000, offset = 0) {
  const [photos, setPhotos] = useState<string[]>(FALLBACK_PHOTOS)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    let alive = true
    void discoverPhotos().then((list) => {
      if (!alive) return
      setPhotos(list)
      setIndex(Math.floor(Math.random() * list.length))
    })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (photos.length <= 1) return
    let timer = 0
    const tick = () => {
      // 不定时轮换：每次在 minMs~maxMs 之间随机等待
      timer = window.setTimeout(() => {
        setIndex((prev) => (prev + 1) % photos.length)
        tick()
      }, minMs + Math.random() * (maxMs - minMs))
    }
    tick()
    return () => window.clearTimeout(timer)
  }, [photos, minMs, maxMs])

  return photos[(index + offset) % photos.length]
}

function getCountdown(time: string) {
  const [h, m] = time.split(':').map(Number)
  const now = new Date()
  const target = new Date(now)
  target.setHours(h, m, 0, 0)
  let diff = target.getTime() - now.getTime()
  if (diff < 0) diff += 24 * 60 * 60 * 1000
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(diff / 3600000))}:${pad(Math.floor(diff / 60000) % 60)}:${pad(Math.floor(diff / 1000) % 60)}`
}

/** 按时间段给开播时间加前缀：02:00 → 凌晨 02:00 */
function liveTimeLabel(time: string) {
  const hour = Number(String(time).split(':')[0])
  const prefix =
    hour < 6 ? '凌晨' : hour < 9 ? '早上' : hour < 12 ? '上午' : hour === 12 ? '中午' : hour < 18 ? '下午' : '晚上'
  return `${prefix} ${time}`
}

function useCountdown(time: string) {
  const [left, setLeft] = useState(() => getCountdown(time))

  useEffect(() => {
    const timer = setInterval(() => setLeft(getCountdown(time)), 1000)
    return () => clearInterval(timer)
  }, [time])

  return left
}

function SectionTag({ index, children }: { index: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="font-mono text-[11px] tracking-[0.16em] text-brand">{index}</span>
      <span className="h-px w-6 bg-line" aria-hidden="true" />
      <span className="text-[11px] tracking-[0.22em] text-muted">{children}</span>
    </div>
  )
}

function StagePass({
  countdown,
  stats,
}: {
  countdown: string
  stats: SiteStats | null
}) {
  const bars = [10, 18, 26, 14, 32, 20, 38, 24, 16, 30, 12, 22, 34, 18, 28, 12, 24, 36, 20, 14, 30, 22, 16, 26]
  const rotating = useStreamerPhoto()
  const photo = stats?.coverUrl || rotating
  const liveNow = !!stats?.liveStatus
  const statusText = liveNow ? '直播中' : stagePass.status
  const nextLive = stats?.nextLive || site.nextLive
  const cardStats = [
    { label: '粉丝', value: stats ? stats.fans.toLocaleString('en-US') : '—' },
    { label: '本周场次', value: stats ? String(stats.weekLive) : '—' },
  ]

  return (
    <div className="stage-pass surface-glass spring-in sheen relative overflow-hidden rounded-[26px] border border-line">
      <div className="flex items-center justify-between border-b border-line/80 px-5 py-3.5">
        <span className="font-mono text-[11px] tracking-[0.2em] text-muted">{stagePass.passNo}</span>
        <span className="flex items-center gap-1.5 font-mono text-[11px] tracking-[0.14em] text-brand">
          <span className="live-dot" aria-hidden="true" />
          {statusText}
        </span>
      </div>

      <div className="relative h-[240px] sm:h-[260px]">
        <svg viewBox="0 0 400 300" aria-hidden="true" className="absolute inset-0 h-full w-full">
          <defs>
            <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff9bb3" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#ff9bb3" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="floor" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ff9bb3" stopOpacity="0" />
              <stop offset="50%" stopColor="#ff9bb3" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#ff9bb3" stopOpacity="0" />
            </linearGradient>
          </defs>

          <polygon points="168,0 232,0 344,262 56,262" fill="url(#beam)" />
          <ellipse cx="200" cy="262" rx="150" ry="26" fill="#ff9bb3" opacity="0.07" />

          <g fill="none" stroke="#ff9bb3">
            <circle cx="200" cy="150" r="118" strokeOpacity="0.14" />
            <circle cx="200" cy="150" r="88" strokeOpacity="0.22" strokeDasharray="2 7" />
            <circle cx="200" cy="150" r="58" strokeOpacity="0.12" />
          </g>

          <g className="orbit">
            <circle cx="200" cy="150" r="104" fill="none" stroke="#ff9bb3" strokeOpacity="0.3" strokeDasharray="1 16" />
            <circle cx="200" cy="46" r="3" fill="#ff9bb3" />
          </g>

          <line x1="40" y1="262" x2="360" y2="262" stroke="url(#floor)" strokeWidth="1" />
        </svg>

        <div className="relative flex h-full flex-col items-center justify-center px-6 text-center">
          <img
            key={photo}
            src={photo}
            alt={`${site.name}的照片`}
            className="rise h-24 w-24 rounded-full border-2 border-brand/60 object-cover shadow-[0_0_28px_rgba(255,155,179,0.25)]"
            loading="lazy"
          />
          <p className="mt-3 font-mono text-[10px] tracking-[0.34em] text-brand-deep">
            {liveNow ? 'LIVE · ON AIR' : stagePass.countdownLabel}
          </p>
          {liveNow ? (
            <p className="mt-2 font-mono text-[2.2rem] leading-none text-cream sm:text-5xl">
              <span className="inline-flex items-center gap-2">
                <span className="live-dot" aria-hidden="true" />
                LIVE
              </span>
            </p>
          ) : (
            <p className="mt-2 font-mono text-[2.2rem] leading-none tabular-nums text-cream sm:text-5xl">{countdown}</p>
          )}
          <p className="mt-3 text-xs text-muted">
            {liveNow ? '正在直播 · 点击首页标题进入直播间' : `距离下次开播（${nextLive}）`}
          </p>
        </div>
      </div>

      <div className="flex h-10 items-end justify-center gap-[3px] overflow-hidden px-6" aria-hidden="true">
        {bars.map((height, index) => (
          <span
            key={index}
            className="eq-bar w-[3px] rounded-full bg-brand/45"
            style={{ height: `${height}px`, animationDelay: `${(index % 8) * 0.22}s` }}
          />
        ))}
      </div>

      <dl className="grid grid-cols-2 border-t border-line/80 text-center">
        {cardStats.map((item, index) => (
          <div key={item.label} className={index > 0 ? 'border-l border-line/80 py-3.5' : 'py-3.5'}>
            <dt className="text-[10px] tracking-[0.12em] text-muted">{item.label}</dt>
            <dd className="mt-1 font-mono text-base text-cream">{item.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 pb-10 pt-12 md:px-8 md:pb-14 md:pt-16">
        <div className="flex flex-col gap-8 md:flex-row md:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-deep font-display text-lg font-bold text-brand-ink">
                狸
              </span>
              <span>
                <span className="block font-display text-[15px]">{site.name}{filing.enabled ? filing.brandSuffix : footer.brandSuffix}</span>
                <span className="block font-mono text-[10px] tracking-[0.18em] text-muted">{footer.enTitle}</span>
              </span>
            </div>
            <p className="mt-4 max-w-sm text-xs leading-6 text-muted">
              {filing.enabled ? filing.footerDesc : footer.desc}
            </p>
          </div>

          <nav aria-label="页脚导航" className="grid grid-cols-2 gap-x-10 gap-y-2 text-[13px] text-muted sm:grid-cols-3">
            <a className="inline-block py-2 transition-colors hover:text-cream" href="#top">{footer.nav.top}</a>
          </nav>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-line pt-6 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p>{filing.enabled ? filing.copyright : footer.copyright}</p>
            <nav aria-label="管理入口" className="mt-1 flex flex-wrap gap-x-4">
              <a
                href="#/admin"
                className="inline-block whitespace-nowrap py-2 text-muted underline-offset-4 transition-colors hover:text-cream hover:underline sm:py-1"
              >
                管理后台
              </a>
              <a
                href="#/studio"
                className="inline-block whitespace-nowrap py-2 text-muted underline-offset-4 transition-colors hover:text-cream hover:underline sm:py-1"
              >
                主播工作台
              </a>
              <a
                href="#/upload"
                className="inline-block whitespace-nowrap py-2 text-muted underline-offset-4 transition-colors hover:text-cream hover:underline sm:py-1"
              >
                管理组上传
              </a>
            </nav>
          </div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono tracking-[0.08em]">
            <span>{filing.enabled ? filing.footnote : footer.footnote}</span>
            {footer.icp ? (
              <a
                href="https://beian.miit.gov.cn/"
                target="_blank"
                rel="noreferrer"
                className="underline-offset-4 transition-colors hover:text-cream hover:underline"
              >
                {footer.icp}
              </a>
            ) : null}
            {footer.police ? (
              <a
                href="https://beian.mps.gov.cn/"
                target="_blank"
                rel="noreferrer"
                title="全国互联网安全管理服务平台"
                className="inline-flex items-center gap-1 underline-offset-4 transition-colors hover:text-cream hover:underline"
              >
                <img
                  src={`${import.meta.env.BASE_URL}gongan.png`}
                  alt="公安备案图标"
                  aria-hidden="true"
                  className="h-3.5 w-auto"
                />
                {footer.police}
              </a>
            ) : null}
          </p>
        </div>
      </div>
    </footer>
  )
}

function PageNav({ scrollRef }: { scrollRef: RefObject<HTMLDivElement | null> }) {
  const [active, setActive] = useState(0)
  const [slides, setSlides] = useState<HTMLElement[]>([])

  useEffect(() => {
    const root = scrollRef.current
    if (!root) return
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-slide]'))
    setSlides(items)
    let frame = 0
    const update = () => {
      frame = 0
      const rootTop = root.getBoundingClientRect().top
      const current = root.scrollTop
      let best = 0
      let bestDist = Number.POSITIVE_INFINITY
      items.forEach((element, index) => {
        const top = element.getBoundingClientRect().top - rootTop + current
        const distance = Math.abs(top - current)
        if (distance < bestDist) {
          bestDist = distance
          best = index
        }
      })
      setActive(best)
    }
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(update)
    }
    root.addEventListener('scroll', onScroll, { passive: true })
    update()
    return () => {
      root.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [scrollRef])

  const go = (index: number) => {
    slides[index]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  if (slides.length === 0) return null

  return (
    <div className="fixed right-3 top-1/2 z-30 hidden -translate-y-1/2 md:right-6 md:block">
      <div className="flex flex-col items-end gap-1.5 rounded-full border border-line bg-ink/90 px-2 py-2.5 shadow-lg shadow-black/20 backdrop-blur-md">
        {slides.map((slide, index) => (
          <button
            key={index}
            type="button"
            onClick={() => go(index)}
            aria-label={`跳到${slide.dataset.label ?? index + 1}`}
            className="group flex items-center gap-2"
          >
            <span className="hidden whitespace-nowrap rounded-full bg-ink-2/90 px-2 py-0.5 font-mono text-[9px] text-muted opacity-0 transition-opacity group-hover:opacity-100 md:block">
              {slide.dataset.label}
            </span>
            <span
              className={`block rounded-full transition-all duration-300 ${
                index === active ? 'h-4 w-1.5 bg-brand' : 'h-1.5 w-1.5 bg-muted/50 group-hover:bg-cream'
              }`}
            />
          </button>
        ))}
      </div>
    </div>
  )
}

function useHashView() {
  const readView = () => {
    if (window.location.hash.startsWith('#/upload')) return 'upload'
    // 备案模式下互动页面不对外，直接回落首页
    if (window.location.hash.startsWith('#/me') && filing.enabled) return 'home'
    if (window.location.hash.startsWith('#/creation') && !filing.enabled) return 'creation'
    if (window.location.hash.startsWith('#/admin')) return 'admin'
    if (window.location.hash.startsWith('#/me')) return 'me'
    if (window.location.hash.startsWith('#/studio')) return 'studio'
    return 'home'
  }
  const [view, setView] = useState<'home' | 'upload' | 'creation' | 'admin' | 'me' | 'studio'>(readView)

  useEffect(() => {
    const onHash = () => {
      setView(readView())
      // home 视图下，#/zone/xxx 自动滚到对应分区
      const hash = window.location.hash
      if (hash.startsWith('#/zone/')) {
        const id = hash.replace('#/zone/', '') // '#/zone/daily_photo' → 'daily_photo'
        // 等 React 渲染完 ContentZones 后再滚
        setTimeout(() => {
          document.getElementById(`zone-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 80)
      }
    }
    window.addEventListener('hashchange', onHash)
    // 首次进入也尝试滚一次（延迟让 ContentZones 加载）
    setTimeout(onHash, 300)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return view
}

type SiteStats = {
  weekLive: number
  totalLive: number
  fans: number
  nextLive?: string
  coverUrl?: string
  liveStatus?: boolean
  updatedAt?: string
}

function useSiteStats() {
  const [stats, setStats] = useState<SiteStats | null>(null)
  useEffect(() => {
    let alive = true
    const pull = () => {
      callApi('stats')
        .then((data) => {
          if (alive && data.stats) setStats(data.stats as SiteStats)
        })
        .catch(() => {
          // 接口不可用时继续展示 content.ts 里的默认数字
        })
    }
    pull()
    const timer = window.setInterval(pull, 60000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') pull()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return stats
}

function DisclaimerModal({ onAgree }: { onAgree: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/85 px-5 backdrop-blur-md">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="disclaimer-title"
        className="w-full max-w-md rounded-2xl border border-line bg-ink-2 p-6 shadow-2xl"
      >
        <p className="font-mono text-[10px] tracking-[0.22em] text-brand">DISCLAIMER</p>
        <h2 id="disclaimer-title" className="mt-2 font-display text-xl">
          友情提示
        </h2>
        <p className="mt-4 text-[14px] leading-7 text-muted">
          {filing.enabled
            ? '本站为个人兴趣站点，仅供欣赏，不涉及任何打赏消费，不具备任何法律效力。'
            : '本站仅供粉丝娱乐，不鼓励、不诱导任何打赏消费行为，不具备任何法律效力。'}
        </p>
        <button type="button" onClick={onAgree} className="btn-primary mt-6 w-full justify-center">
          我已了解，进入本站
        </button>
      </div>
    </div>
  )
}

export default function App() {
  const liveStats = useSiteStats()
  const nextLiveTime = liveStats?.nextLive || site.nextLive
  const countdown = useCountdown(nextLiveTime)
  const view = useHashView()
  const rotatingPhoto = useStreamerPhoto()
  const heroPhoto = liveStats?.coverUrl || rotatingPhoto
  const pageScrollRef = useRef<HTMLDivElement>(null)
  useRevealOnScroll()

  // 标题艺术字体：由后台「外观与字体」控制
  useEffect(() => {
    document.documentElement.dataset.titleFont = appearance.titleFont || 'default'
  }, [])
  const [showDisclaimer, setShowDisclaimer] = useState(() => {
    try {
      return window.sessionStorage.getItem('xl-disclaimer-ok') !== '1'
    } catch {
      return true
    }
  })

  const acceptDisclaimer = () => {
    setShowDisclaimer(false)
    try {
      window.sessionStorage.setItem('xl-disclaimer-ok', '1')
    } catch {
      // ignore
    }
  }

  if (view === 'admin') {
    return (
      <Suspense
        fallback={<div className="grid min-h-screen place-items-center bg-ink font-mono text-xs text-muted">加载后台…</div>}
      >
        <AdminPage />
      </Suspense>
    )
  }

  if (view === 'studio') {
    return (
      <Suspense
        fallback={<div className="grid min-h-screen place-items-center bg-ink font-mono text-xs text-muted">加载中…</div>}
      >
        <StudioPage />
      </Suspense>
    )
  }

  if (view === 'me') {
    return (
      <Suspense
        fallback={<div className="grid min-h-screen place-items-center bg-ink font-mono text-xs text-muted">加载中…</div>}
      >
        <MePage />
      </Suspense>
    )
  }

  if (view === 'upload') {
    return (
      <div id="top" className="grain min-h-screen bg-ink text-cream">
        <AdminUploadPage />
      </div>
    )
  }

  if (view === 'creation') {
    return (
      <div id="top" className="grain min-h-screen bg-ink text-cream">
        <CreationPage />
      </div>
    )
  }

  return (
    <div id="top" className="grain h-dvh overflow-hidden bg-ink text-cream">
      <header className="fixed inset-x-0 top-0 z-40 border-b border-line/70 bg-ink/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 md:px-8">
          <a
            href="#top"
            onClick={(event) => {
              event.preventDefault()
              pageScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="flex items-center gap-2.5"
            aria-label="小狸狸子应援站首页"
          >
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-deep font-display text-lg font-bold text-brand-ink">
              狸
            </span>
            <span className="leading-tight">
              <span className="block font-display text-[15px] tracking-wide">{site.name}</span>
              <span className="hidden font-mono text-[10px] tracking-[0.18em] text-muted sm:block">{header.brandSub}</span>
            </span>
          </a>

          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <a
              href="#/studio"
              className="hidden rounded-full border border-line px-3 py-2 font-mono text-[11px] text-muted transition-colors hover:border-brand/50 hover:text-cream sm:block"
            >
              工作台
            </a>
            {filing.enabled ? null : (
              <>
                <a
                  href="#/me"
                  className="rounded-full border border-line px-3 py-2 font-mono text-[11px] text-muted transition-colors hover:border-brand/50 hover:text-cream"
                >
                  我的
                </a>
                <a href="#/creation" className="btn-primary btn-sm">
                  {header.cta}
                </a>
              </>
            )}
            <span className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-2 font-mono text-[11px] text-muted">
              <span className="live-dot" aria-hidden="true" />
              {liveTimeLabel(nextLiveTime)}
            </span>
          </div>
        </div>
      </header>

      <main
        ref={pageScrollRef}
        className="h-dvh overflow-y-auto overscroll-contain scroll-smooth scroll-pt-16 pt-16 pb-14 md:pb-0"
      >
        <section
          data-slide
          data-label="首屏"
          className="hero-glow mesh-bg relative flex min-h-[calc(100dvh-7.5rem)] flex-col justify-center overflow-hidden md:min-h-[calc(100dvh-4rem)]"
        >
          <AmbientField className="pointer-events-none absolute inset-0 h-full w-full" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            <img
              key={heroPhoto}
              src={heroPhoto}
              alt=""
              className="h-full w-full object-cover opacity-70"
              loading="eager"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-ink/70 via-ink/82 to-ink" />
            <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/70 to-transparent" />
          </div>
          <div className="relative mx-auto max-w-6xl px-5 pb-10 pt-8 md:px-8 md:pb-14 md:pt-12">
            <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-16">
              <div className="rise">
                <SectionTag index="01">{filing.enabled ? filing.heroTag : hero.tag}</SectionTag>

                <div className="mt-6 flex items-center gap-4">
                  <img
                    key={heroPhoto}
                    src={heroPhoto}
                    alt={`${site.name}的照片`}
                    className="rise h-16 w-16 rounded-2xl border border-line object-cover"
                    loading="lazy"
                  />
                  <div>
                    <p className="font-display text-lg text-cream">{site.name} {hero.nameSuffix}</p>
                    <p className="mt-0.5 text-xs text-muted">{hero.role}</p>
                  </div>
                </div>

                <h1 className="art-title mt-5 font-display text-[2.55rem] leading-[1.16] tracking-tight sm:text-5xl md:text-[3.7rem] md:leading-[1.14]">
                  {liveTimeLabel(nextLiveTime)}，
                  <br />
                  <span className="text-brand">{hero.titleAccent}</span>{hero.titleTail}
                </h1>
                <p className="mt-5 max-w-md text-[15px] leading-7 text-muted md:text-base">
                  {filing.enabled ? filing.heroDesc : hero.desc}
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  {filing.enabled ? (
                    <p className="font-mono text-[11px] tracking-[0.08em] text-muted">{filing.heroNote}</p>
                  ) : (
                    <>
                      <a href="#/creation" className="btn-primary">
                        {hero.primaryCta}
                        <span aria-hidden="true">→</span>
                      </a>
                      <a href="#/zone/daily_photo" className="link-arrow">
                        看看照片
                        <span aria-hidden="true">→</span>
                      </a>
                    </>
                  )}
                </div>

                <dl className="mt-7 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-4">
                  <div>
                    <dt className="text-[11px] text-muted">{hero.stats[0].label}</dt>
                    <dd className="mt-1 font-mono text-lg text-cream">
                      {liveStats ? `${liveStats.weekLive} 场` : hero.stats[0].value}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted">{hero.stats[1].label}</dt>
                    <dd className="mt-1 font-mono text-lg text-cream">
                      {liveStats ? liveStats.totalLive.toLocaleString('en-US') : hero.stats[1].value}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted">{hero.stats[2].label}</dt>
                    <dd className="mt-1 font-mono text-lg text-cream">
                      {liveStats ? liveStats.fans.toLocaleString('en-US') : hero.stats[2].value}
                    </dd>
                  </div>
                </dl>
                {liveStats?.updatedAt ? (
                  <p className="mt-2 font-mono text-[11px] tracking-[0.08em] text-muted">
                    数据更新于 {liveStats.updatedAt} · 由管理组维护
                  </p>
                ) : null}
              </div>

              <StagePass countdown={countdown} stats={liveStats} />
            </div>
          </div>
        </section>

        <div data-slide data-label="标语" className="flex min-h-[calc(100dvh-7.5rem)] flex-col justify-center md:min-h-[calc(100dvh-4rem)]">
          <TaglineReveal />
        </div>

        <div data-slide data-label="内容分区" className="flex min-h-[calc(100dvh-7.5rem)] flex-col justify-center md:min-h-[calc(100dvh-4rem)]">
          <ContentZones />
        </div>
        <div data-slide data-label="页脚" className="flex min-h-[calc(100dvh-7.5rem)] flex-col justify-center md:min-h-[calc(100dvh-4rem)]">
          <Footer />
        </div>
      </main>

      <PageNav scrollRef={pageScrollRef} />
      <PointerGlow />
      <SparkBurst />
      {showDisclaimer ? <DisclaimerModal onAgree={acceptDisclaimer} /> : null}
    </div>
  )
}
