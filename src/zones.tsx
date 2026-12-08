import { useCallback, useEffect, useRef, useState } from 'react'
import { COMPRESS_MAX, COMPRESS_THRESHOLD, VIDEO_MAX, captureVideoCover, compressVideo } from './lib/video'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import {
  adminZones,
  creationPage,
  fanZones,
  filing,
  pointsRules,
  rewards,
  site,
  uploadGate,
  uploadPage,
  zoneSection,
} from './content'

export const API_URL =
  'https://fox-station-d9gzkxmycd5dabe06-1531629085.ap-shanghai.app.tcloudbase.com/api/upload'

export type ZoneItem = {
  id: number
  nickname: string
  kind: string
  category: string
  title: string
  note: string
  file_url: string
  thumb_url: string
  video_url: string
  xhs_url: string
  douyin_url: string
  other_url: string
  duration: number | null
  created_at: string
  published_at: string
}

type Profile = { points: number; streak: number; checkedToday: boolean; todayTotal: number }

type ApiResponse = { ok: boolean; error?: string; [key: string]: unknown }

export async function callApi(action: string, payload: Record<string, unknown> = {}): Promise<ApiResponse> {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }),
  })
  const data = (await res.json().catch(() => null)) as ApiResponse | null
  if (!res.ok || !data?.ok) throw new Error(data?.error || `HTTP ${res.status}`)
  return data
}

export async function uploadApi(form: FormData): Promise<ApiResponse> {
  const res = await fetch(API_URL, { method: 'POST', body: form })
  const data = (await res.json().catch(() => null)) as ApiResponse | null
  if (!res.ok || !data?.ok) throw new Error(data?.error || `HTTP ${res.status}`)
  return data
}

/** 直传 COS：先取签名，再 PUT 到对象存储，绕开云函数请求体大小限制 */
export async function uploadDirect(
  file: File,
  options: { purpose: 'admin' | 'creation'; category?: string; adminToken?: string; streamerToken?: string },
): Promise<{ file_path: string; file_url: string; kind: string }> {
  const sign = await callApi('sign', {
    purpose: options.purpose,
    category: options.category,
    admin_token: options.adminToken,
    streamer_token: options.streamerToken,
    filename: file.name,
    content_type: file.type,
    size: file.size,
  })
  const uploadUrl = String(sign.upload_url || '')
  if (!uploadUrl) throw new Error('获取上传地址失败')
  const put = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  })
  if (!put.ok) throw new Error(`文件上传失败（HTTP ${put.status}）`)
  return {
    file_path: String(sign.file_path || ''),
    file_url: String(sign.file_url || ''),
    kind: String(sign.kind || ''),
  }
}

/** 把图片缩放到指定最长边并转成 JPEG；失败或无需压缩时返回 null（回退原图） */
async function compressImage(file: File, maxSize: number, quality: number): Promise<File | null> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return null
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
    if (scale === 1 && file.type === 'image/jpeg' && file.size < 400 * 1024) {
      bitmap.close()
      return null
    }
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      bitmap.close()
      return null
    }
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob) return null
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`, { type: 'image/jpeg' })
  } catch {
    return null
  }
}

/** 图片：压缩原图并额外生成缩略图；视频：截一帧做封面，6–40MB 先压缩再上传，更大则直传原片 */
export async function uploadPhoto(
  file: File,
  options: {
    purpose: 'admin' | 'creation'
    category?: string
    adminToken?: string
    streamerToken?: string
    onVideoProgress?: (percent: number) => void
  },
): Promise<{ file_path: string; file_url: string; thumb_path: string; thumb_url: string; kind: string; size: number }> {
  if (file.type.startsWith('video/')) {
    let target = file
    if (file.size > COMPRESS_THRESHOLD && file.size <= COMPRESS_MAX) {
      try {
        target = await compressVideo(file, options.onVideoProgress)
      } catch {
        target = file
      }
    }
    const cover = await captureVideoCover(target).catch(() => null)
    const up = await uploadDirect(target, options)
    const coverUp = cover ? await uploadDirect(cover, options).catch(() => null) : null
    return {
      ...up,
      thumb_path: coverUp?.file_path || '',
      thumb_url: coverUp?.file_url || '',
      size: target.size,
    }
  }
  if (!file.type.startsWith('image/')) {
    const up = await uploadDirect(file, options)
    return { ...up, thumb_path: '', thumb_url: '', size: file.size }
  }
  const full = (await compressImage(file, 2200, 0.9)) || file
  const thumb = (await compressImage(file, 720, 0.8)) || full
  const fullUp = await uploadDirect(full, options)
  const thumbUp = thumb === full ? fullUp : await uploadDirect(thumb, options)
  return {
    file_path: fullUp.file_path,
    file_url: fullUp.file_url,
    thumb_path: thumbUp.file_path,
    thumb_url: thumbUp.file_url,
    kind: fullUp.kind,
    size: full.size,
  }
}

function makeId(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  } catch {
    // ignore
  }
  return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

/** 从粘贴的分享文案里取出真正的链接（抖音/小红书分享常带标题和表情） */
export function cleanUrl(raw: string): string {
  const value = String(raw || '').trim()
  const match = value.match(/https?:\/\/[^\s"'<>\u4e00-\u9fa5]+/i)
  const url = match ? match[0] : value
  return url.replace(/[),.;!?，。；、）】]+$/g, '')
}

function isHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function useDeviceId(): string {
  const [id] = useState(() => {
    const saved = readStored('xl-device-id')
    if (saved) return saved
    const next = makeId()
    writeStored('xl-device-id', next)
    return next
  })
  return id
}

export function useFanProfile() {
  const deviceId = useDeviceId()
  const [profile, setProfile] = useState<Profile>({ points: 0, streak: 0, checkedToday: false, todayTotal: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(
    async (nickname?: string) => {
      try {
        const data = await callApi('profile', { device_id: deviceId, nickname: nickname || '' })
        setProfile({
          points: Number(data.points || 0),
          streak: Number(data.streak || 0),
          checkedToday: Boolean(data.checkedToday),
          todayTotal: Number(data.todayTotal || 0),
        })
        setError('')
      } catch (e) {
        setError(e instanceof Error ? e.message : '加载失败')
      } finally {
        setLoading(false)
      }
    },
    [deviceId],
  )

  useEffect(() => {
    void refresh()
  }, [refresh])

  const checkIn = useCallback(
    async (nickname?: string) => {
      const data = await callApi('checkin', { device_id: deviceId, nickname: nickname || '' })
      setProfile({
        points: Number(data.points || 0),
        streak: Number(data.streak || 0),
        checkedToday: Boolean(data.checkedToday),
        todayTotal: Number(data.todayTotal || 0),
      })
      return Number(data.reward || 0)
    },
    [deviceId],
  )

  return { deviceId, profile, loading, error, refresh, checkIn }
}

function formatDate(value: string): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')}`
}

function useZoneItems(category: string) {
  const [items, setItems] = useState<ZoneItem[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const data = await callApi('list', { category })
      setItems(Array.isArray(data.items) ? (data.items as ZoneItem[]) : [])
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [category])

  useEffect(() => {
    void load()
  }, [load])

  return { items, loading, reload: load }
}

function ZoneHead({
  index,
  en,
  label,
  desc,
  badge,
  action,
}: {
  index: string
  en: string
  label: string
  desc: string
  badge?: string
  action?: { href: string; label: string }
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="font-mono text-[11px] tracking-[0.22em] text-brand">
          {index} · {en}
        </p>
        <h3 className="art-title mt-2 font-display text-xl md:text-2xl">{label}</h3>
        <p className="mt-1.5 max-w-xl text-[13px] leading-6 text-muted">{desc}</p>
      </div>
      <div className="flex items-center gap-3">
        {badge ? (
          <span className="rounded-full border border-line px-2.5 py-1 font-mono text-[10px] text-muted">{badge}</span>
        ) : null}
        {action ? (
          <a href={action.href} className="link-arrow text-[13px]">
            {action.label}
            <span aria-hidden="true">→</span>
          </a>
        ) : null}
      </div>
    </div>
  )
}

/** 图片灯箱：点击缩略图后在页面内直接预览，支持左右切换、Esc 关闭 */
export function ImageLightbox({
  images,
  index,
  onChange,
  onClose,
}: {
  images: string[]
  index: number | null
  onChange: (next: number) => void
  onClose: () => void
}) {
  const open = index !== null && Boolean(images[index])

  useEffect(() => {
    if (!open || index === null) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowRight') onChange((index + 1) % images.length)
      if (event.key === 'ArrowLeft') onChange((index - 1 + images.length) % images.length)
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [open, index, images.length, onChange, onClose])

  if (!open || index === null) return null
  const src = images[index]

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="图片预览"
      className="fixed inset-0 z-[80] flex flex-col bg-black/92 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="flex items-center justify-between px-4 py-3 text-[12px] text-white/70" onClick={(e) => e.stopPropagation()}>
        <span className="font-mono">
          {index + 1} / {images.length}
        </span>
        <div className="flex items-center gap-4">
          <a href={src} target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-white hover:underline">
            查看原图
          </a>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/25 px-3 py-1 text-[11px] text-white/80 transition-colors hover:border-white/60 hover:text-white"
          >
            关闭
          </button>
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center overflow-hidden px-3 pb-6">
        <img
          src={src}
          alt="预览图片"
          onClick={(e) => e.stopPropagation()}
          className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
        />
      </div>
      {images.length > 1 ? (
        <>
          <button
            type="button"
            aria-label="上一张"
            onClick={(e) => {
              e.stopPropagation()
              onChange((index - 1 + images.length) % images.length)
            }}
            className="carousel-arrow absolute left-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-xl text-white/80 hover:bg-black/70 hover:text-white"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="下一张"
            onClick={(e) => {
              e.stopPropagation()
              onChange((index + 1) % images.length)
            }}
            className="carousel-arrow absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-xl text-white/80 hover:bg-black/70 hover:text-white"
          >
            ›
          </button>
        </>
      ) : null}
    </div>
  )
}

function SwipeRow({ children, className }: { children: ReactNode; className: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  const update = useCallback(() => {
    const el = ref.current
    if (!el) return
    const left = el.scrollLeft > 4
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
    setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }))
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    update()
    el.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      el.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [update])

  const page = (dir: -1 | 1) => {
    const el = ref.current
    if (!el) return
    el.scrollBy({ left: dir * Math.max(260, el.clientWidth * 0.8), behavior: 'smooth' })
  }

  return (
    <div className="relative mt-4">
      <div ref={ref} className={className}>
        {children}
      </div>
      <button
        type="button"
        aria-label="向左翻页"
        onClick={() => page(-1)}
        className={`carousel-arrow absolute left-1 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-line bg-ink/90 text-base text-cream shadow-lg backdrop-blur md:grid ${
          edges.left ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        ‹
      </button>
      <button
        type="button"
        aria-label="向右翻页"
        onClick={() => page(1)}
        className={`carousel-arrow absolute right-1 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-line bg-ink/90 text-base text-cream shadow-lg backdrop-blur md:grid ${
          edges.right ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        ›
      </button>
    </div>
  )
}

function ImageGrid({ items, swipe = false }: { items: ZoneItem[]; swipe?: boolean }) {
  const [preview, setPreview] = useState<number | null>(null)
  const images = items.map((item) => item.file_url || item.thumb_url || '')

  const cards = items.map((item, i) => (
    <button
      type="button"
      key={item.id}
      onClick={() => images[i] && setPreview(i)}
      className={`image-card group relative aspect-[4/5] overflow-hidden rounded-xl border border-line bg-ink-3 text-left ${
        swipe ? 'w-[66vw] shrink-0 snap-start sm:w-[calc((100%-1.25rem)/3)]' : ''
      }`}
    >
      {item.file_url ? (
        <img
          src={item.file_url || item.thumb_url}
          alt={item.title || item.note || '分区图片'}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
      ) : (
        <span className="grid h-full place-items-center text-xs text-muted">暂无图片</span>
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/90 to-transparent px-2.5 pb-2 pt-8">
        {item.title || item.note ? (
          <span className="block truncate text-[11px] text-cream">{item.title || item.note}</span>
        ) : null}
        <span className={`block font-mono text-[11px] text-muted ${item.title || item.note ? 'mt-0.5' : ''}`}>
          @{item.nickname} · {formatDate(item.published_at || item.created_at)}
        </span>
      </span>
    </button>
  ))

  return (
    <>
      {swipe ? (
        <SwipeRow className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {cards}
        </SwipeRow>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">{cards}</div>
      )}
      <ImageLightbox images={images} index={preview} onChange={setPreview} onClose={() => setPreview(null)} />
    </>
  )
}

function VideoGrid({ items, swipe = false }: { items: ZoneItem[]; swipe?: boolean }) {
  const cards = items.map((item) => (
    <article
      key={item.id}
      className={`overflow-hidden rounded-xl border border-line bg-ink-2 ${
        swipe ? 'w-[80vw] shrink-0 snap-start sm:w-[calc((100%-0.75rem)/2)]' : ''
      }`}
    >
      {item.file_url ? (
        <video
          src={item.file_url}
          controls
          preload="metadata"
          poster={item.thumb_url || undefined}
          className="aspect-video w-full bg-black"
        />
      ) : (
        <div className="grid aspect-video place-items-center text-xs text-muted">暂无视频</div>
      )}
      <div className="p-3">
        <h4 className="text-[13px] text-cream">{item.title || '16 级升级记录'}</h4>
        <p className="mt-1 text-[11px] text-muted">
          @{item.nickname} · {formatDate(item.published_at || item.created_at)}
          {item.duration ? ` · ${item.duration} 秒` : ''}
        </p>
      </div>
    </article>
  ))

  if (!swipe) {
    return <div className="mt-4 grid gap-3 sm:grid-cols-2">{cards}</div>
  }

  return (
    <SwipeRow className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {cards}
    </SwipeRow>
  )
}

function NoticeList({ items }: { items: ZoneItem[] }) {
  return (
    <div className="mt-4 space-y-3">
      {items.map((item) => (
        <article key={item.id} className="overflow-hidden rounded-xl border border-line bg-ink-2 md:flex">
          {item.file_url ? (
            <a href={item.file_url} target="_blank" rel="noreferrer" className="block md:w-56 md:shrink-0">
              <img
                src={item.file_url || item.thumb_url}
                alt={item.title || '通知配图'}
                loading="lazy"
                className="h-40 w-full object-cover md:h-full"
              />
            </a>
          ) : null}
          <div className="flex-1 p-4 md:p-5">
            <div className="flex items-center justify-between gap-3">
              <h4 className="font-display text-base text-cream">{item.title || '通知'}</h4>
              <span className="shrink-0 font-mono text-[10px] text-muted">
                {formatDate(item.published_at || item.created_at)}
              </span>
            </div>
            {item.note ? <p className="mt-2 whitespace-pre-line text-[13px] leading-6 text-muted">{item.note}</p> : null}
          </div>
        </article>
      ))}
    </div>
  )
}

/** 抖音内置浏览器会拦截跳回抖音 App，点了没反应时给一段手动打开的提示 */
function isDouyinWebview(): boolean {
  return /aweme|bytedance|bytelocale|douyin|toutiao/i.test(navigator.userAgent)
}

function OpenHint({ url, onClose }: { url: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <div className="fixed inset-x-0 bottom-4 z-[60] mx-auto w-[min(92vw,420px)] rounded-2xl border border-line bg-ink-2/95 p-4 shadow-xl backdrop-blur">
      <p className="text-[12px] leading-5 text-cream">
        没跳转？点右上角「···」选「在浏览器打开」，或复制链接后到抖音里粘贴搜索。
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => void copy()} className="btn-primary btn-sm flex-1">
          {copied ? '已复制' : '复制链接'}
        </button>
        <button type="button" onClick={onClose} className="rounded-full border border-line px-3 py-1.5 text-[11px] text-muted">
          关闭
        </button>
      </div>
    </div>
  )
}

function CreationGrid({ items }: { items: ZoneItem[] }) {
  const [hint, setHint] = useState<string | null>(null)

  const openLink = (event: { preventDefault: () => void }, url: string) => {
    if (!isDouyinWebview()) return
    // 若 1.5 秒后页面仍在前台，说明没有跳到抖音 App
    window.setTimeout(() => {
      if (!document.hidden) setHint(url)
    }, 1500)
    void event
  }

  return (
    <>
    {hint ? <OpenHint url={hint} onClose={() => setHint(null)} /> : null}
    <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      {items.map((item) => (
        <article key={item.id} className="overflow-hidden rounded-xl border border-line bg-ink-2">
          {item.file_url ? (
            item.kind === 'video' ? (
              <video
                src={item.file_url}
                controls
                preload="metadata"
                poster={item.thumb_url || undefined}
                className="aspect-[4/5] w-full bg-black object-cover"
              />
            ) : (
              <a href={item.file_url} target="_blank" rel="noreferrer">
                <img
                  src={item.file_url || item.thumb_url}
                  alt={item.note || '二创作品'}
                  loading="lazy"
                  className="aspect-[4/5] w-full object-cover"
                />
              </a>
            )
          ) : (
            <div className="grid aspect-[4/5] place-items-center bg-gradient-to-br from-brand/25 to-ink-3 px-3 text-center text-[11px] text-muted">
              二创作品
            </div>
          )}
          <div className="p-3">
            <p className="line-clamp-2 text-[12px] leading-5 text-cream">{item.note || '粉丝二创'}</p>
            <p className="mt-1 text-[11px] text-muted">@{item.nickname}</p>
            <div className="mt-2 flex gap-2 text-[10px]">
              {item.xhs_url ? (
                <a href={cleanUrl(item.xhs_url)} target="_blank" rel="noreferrer" onClick={(e) => openLink(e, cleanUrl(item.xhs_url))} className="text-brand underline-offset-2 hover:underline">
                  小红书
                </a>
              ) : null}
              {item.douyin_url ? (
                <a href={cleanUrl(item.douyin_url)} target="_blank" rel="noreferrer" onClick={(e) => openLink(e, cleanUrl(item.douyin_url))} className="text-brand underline-offset-2 hover:underline">
                  抖音
                </a>
              ) : null}
              {item.other_url ? (
                <a href={cleanUrl(item.other_url)} target="_blank" rel="noreferrer" onClick={(e) => openLink(e, cleanUrl(item.other_url))} className="text-brand underline-offset-2 hover:underline">
                  其他平台
                </a>
              ) : null}
            </div>
          </div>
        </article>
      ))}
    </div>
    </>
  )
}

function ZoneBlock({ category }: { category: string }) {
  const { items, loading } = useZoneItems(category)
  const zone = adminZones.find((z) => z.key === category)
  if (!zone) return null
  const shown = items.slice(0, 9)
  // 空分区：只留一行标题和占位语，不再用整张卡片占满屏幕
  if (!loading && shown.length === 0) {
    return (
      <div
        id={`zone-${category}`}
        data-reveal
        className="scroll-mt-24 rounded-2xl border border-dashed border-line bg-ink-2/20 px-4 py-3"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="font-mono text-[11px] tracking-[0.22em] text-brand">
            {zone.index} · {zone.en}
          </p>
          <span className="text-[12px] text-muted">{zoneSection.empty}</span>
        </div>
        <h3 className="art-title mt-1 font-display text-lg">{zone.label}</h3>
      </div>
    )
  }
  return (
    <div
      id={`zone-${category}`}
      data-reveal
      className="surface scroll-mt-24 rounded-2xl border border-line p-4 md:p-6"
    >
      <ZoneHead
        index={zone.index}
        en={zone.en}
        label={zone.label}
        desc={filing.enabled ? filing.zoneDescs[zone.key] ?? zone.desc : zone.desc}
        badge={zoneSection.adminOnly}
      />
      {loading ? (
        <p className="mt-4 font-mono text-[11px] text-muted">加载中…</p>
      ) : shown.length === 0 ? (
        <p className="mt-4 text-[13px] text-muted">{zoneSection.empty}</p>
      ) : zone.hasText ? (
        <NoticeList items={shown} />
      ) : zone.media === 'video' ? (
        <VideoGrid items={shown} swipe />
      ) : (
        <ImageGrid items={shown} swipe />
      )}
    </div>
  )
}

export function PointsPanel({ compact = false }: { compact?: boolean }) {
  const { deviceId, profile, loading, checkIn } = useFanProfile()
  const [status, setStatus] = useState('')
  const [records, setRecords] = useState<{ id: number; item_label: string; cost: number; status: string; created_at: string }[]>([])
  const [busy, setBusy] = useState(false)
  const [contact, setContact] = useState('')
  const [items, setItems] = useState<{ key: string; label: string; cost: number; hint?: string; badge?: string }[]>(rewards)
  const [notices, setNotices] = useState<
    { id: number; title: string; body: string; kind: string; is_read: boolean; created_at: string }[]
  >([])

  const loadRewards = useCallback(async () => {
    try {
      const data = await callApi('rewards')
      if (Array.isArray(data.items) && data.items.length) {
        setItems(
          data.items as { key: string; label: string; cost: number; hint?: string; badge?: string }[],
        )
      }
    } catch {
      // 保留默认档位，后台配置读取失败时不影响展示
    }
  }, [])

  const loadRecords = useCallback(async () => {
    try {
      const data = await callApi('redemptions', { device_id: deviceId })
      setRecords(Array.isArray(data.items) ? (data.items as typeof records) : [])
    } catch {
      setRecords([])
    }
  }, [deviceId])

  const loadNotices = useCallback(async () => {
    try {
      const data = await callApi('notifications', { device_id: deviceId })
      setNotices(Array.isArray(data.items) ? (data.items as typeof notices) : [])
    } catch {
      setNotices([])
    }
  }, [deviceId])

  useEffect(() => {
    void loadRecords()
    void loadNotices()
    void loadRewards()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceId])

  const handleCheckin = async () => {
    setBusy(true)
    try {
      const reward = await checkIn()
      setStatus(reward > 0 ? pointsRules.checkinGot : pointsRules.checkinDone)
    } catch (e) {
      setStatus(e instanceof Error ? e.message : pointsRules.redeemError)
    } finally {
      setBusy(false)
    }
  }

  const handleRedeem = async (key: string) => {
    if (contact.trim().length < 3) {
      setStatus('请先填写微信号或手机号，方便管理组联系发放')
      return
    }
    setBusy(true)
    try {
      await callApi('redeem', {
        device_id: deviceId,
        item_key: key,
        contact: contact.trim(),
      })
      setStatus(pointsRules.redeemDone)
      await Promise.all([loadRecords(), loadNotices()])
    } catch (e) {
      setStatus(e instanceof Error ? e.message : pointsRules.redeemError)
    } finally {
      setBusy(false)
    }
  }

  const markAllRead = async () => {
    try {
      await callApi('notifications_read', { device_id: deviceId })
      await loadNotices()
    } catch {
      // ignore
    }
  }

  return (
    <div className={`rounded-2xl border border-line bg-ink-2 p-5 ${compact ? '' : 'md:p-6'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-[10px] tracking-[0.2em] text-brand">{pointsRules.title}</p>
        <button type="button" onClick={handleCheckin} disabled={busy || loading} className="btn-primary btn-sm">
          {profile.checkedToday ? pointsRules.checkinDone : '打卡 +1'}
        </button>
      </div>
      <p className="mt-3 font-mono text-4xl text-cream">{profile.points}</p>
      <p className="mt-1 text-[12px] text-muted">
        {pointsRules.streakPrefix}
        {profile.streak}
        {pointsRules.streakSuffix} · {profile.todayTotal}
        {pointsRules.todaySuffix}
      </p>
      {status ? <p className="mt-2 text-[11px] text-brand">{status}</p> : null}

      <div className="mt-5 border-t border-line pt-4">
        <p className="text-[13px] text-cream">{pointsRules.redeemTitle}</p>
        <p className="mt-1 text-[11px] leading-5 text-muted">{pointsRules.redeemHint}</p>
        <input
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          placeholder="微信号 / 手机号（用于发放联系）"
          className="mt-3 w-full rounded-xl border border-line bg-transparent px-3 py-2 text-[12px] text-cream outline-none placeholder:text-muted focus:border-brand"
        />
        <ul className="mt-3 space-y-2">
          {items.map((reward) => {
            const enough = profile.points >= reward.cost
            return (
              <li key={reward.key} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5">
                <span>
                  <span className="block text-[13px] text-cream">
                    {reward.label}
                    {reward.badge ? (
                      <span className="ml-2 rounded-full bg-brand/15 px-1.5 py-0.5 font-mono text-[9px] text-brand">
                        {reward.badge}
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block font-mono text-[10px] text-muted">
                    {reward.cost} 积分 · {reward.hint}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={!enough || busy}
                  onClick={() => handleRedeem(reward.key)}
                  className={`btn-sm ${enough ? 'btn-ghost' : 'cursor-not-allowed border border-line text-muted opacity-60'}`}
                >
                  {enough ? pointsRules.redeem : `${pointsRules.redeemNeed}${reward.cost - profile.points}${pointsRules.redeemNeedSuffix}`}
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      {records.length > 0 ? (
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-[12px] text-muted">{pointsRules.recordsTitle}</p>
          <ul className="mt-2 space-y-1.5">
            {records.map((r) => (
              <li key={r.id} className="flex items-center justify-between text-[11px] text-muted">
                <span>
                  {r.item_label} · {r.cost} 分
                </span>
                <span className="text-brand">{pointsRules.status[r.status] || r.status}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {notices.length > 0 ? (
        <div className="mt-4 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] text-muted">
              审核与兑换通知
              {notices.some((n) => !n.is_read) ? (
                <span className="ml-2 rounded-full bg-brand/15 px-1.5 py-0.5 font-mono text-[9px] text-brand">
                  {notices.filter((n) => !n.is_read).length} 条未读
                </span>
              ) : null}
            </p>
            {notices.some((n) => !n.is_read) ? (
              <button type="button" onClick={() => void markAllRead()} className="text-[11px] text-muted underline-offset-2 hover:text-cream hover:underline">
                全部已读
              </button>
            ) : null}
          </div>
          <ul className="mt-2 space-y-2">
            {notices.slice(0, 5).map((n) => (
              <li key={n.id} className="rounded-xl border border-line px-3 py-2">
                <p className="text-[12px] text-cream">
                  {n.is_read ? '' : <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-brand align-middle" />}
                  {n.title}
                </p>
                <p className="mt-0.5 text-[11px] leading-5 text-muted">{n.body}</p>
                <p className="mt-0.5 font-mono text-[9px] text-muted">{String(n.created_at).slice(0, 16).replace('T', ' ')}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

/** 投稿页侧栏：只保留审核与兑换通知，不再展示积分 / 打卡 / 兑换入口 */
export function FanNotices() {
  const { deviceId } = useFanProfile()
  const [notices, setNotices] = useState<
    { id: number; title: string; body: string; kind: string; is_read: boolean; created_at: string }[]
  >([])

  const loadNotices = useCallback(async () => {
    try {
      const data = await callApi('notifications', { device_id: deviceId })
      setNotices(Array.isArray(data.items) ? (data.items as typeof notices) : [])
    } catch {
      setNotices([])
    }
  }, [deviceId])

  useEffect(() => {
    void loadNotices()
  }, [loadNotices])

  const markAllRead = async () => {
    try {
      await callApi('notifications_read', { device_id: deviceId })
      await loadNotices()
    } catch {
      // ignore
    }
  }

  if (notices.length === 0) return null

  return (
    <div className="rounded-2xl border border-line bg-ink-2/50 p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] text-muted">
          审核与兑换通知
          {notices.some((n) => !n.is_read) ? (
            <span className="ml-2 rounded-full bg-brand/15 px-1.5 py-0.5 font-mono text-[9px] text-brand">
              {notices.filter((n) => !n.is_read).length} 条未读
            </span>
          ) : null}
        </p>
        {notices.some((n) => !n.is_read) ? (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="text-[11px] text-muted underline-offset-2 hover:text-cream hover:underline"
          >
            全部已读
          </button>
        ) : null}
      </div>
      <ul className="mt-2 space-y-2">
        {notices.slice(0, 5).map((n) => (
          <li key={n.id} className="rounded-xl border border-line px-3 py-2">
            <p className="text-[12px] text-cream">
              {n.is_read ? '' : <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-brand align-middle" />}
              {n.title}
            </p>
            <p className="mt-0.5 text-[11px] leading-5 text-muted">{n.body}</p>
            <p className="mt-0.5 font-mono text-[9px] text-muted">{String(n.created_at).slice(0, 16).replace('T', ' ')}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** 打卡榜：每个访客一个专属 ID，每天一条记录，断一天连续天数重新算，不涉及任何积分 */
type CheckinRow = { label: string; time: string; streak: number; mine?: boolean }

const CHECKIN_ID_KEY = 'xl-checkin-id'

/** 本地存储在某些 App 内置浏览器里会被清掉，这里用 cookie 兜一层 */
function readCookie(key: string): string {
  try {
    const match = document.cookie.match(new RegExp(`(?:^|; )${key}=([^;]*)`))
    return match ? decodeURIComponent(match[1]) : ''
  } catch {
    return ''
  }
}

function writeCookie(key: string, value: string) {
  try {
    document.cookie = `${key}=${encodeURIComponent(value)}; path=/; max-age=31536000; SameSite=Lax`
  } catch {
    // 忽略
  }
}

export function readStored(key: string): string {
  try {
    const saved = window.localStorage.getItem(key)
    if (saved) return saved
  } catch {
    // 隐私模式忽略
  }
  return readCookie(key)
}

export function writeStored(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // 隐私模式忽略
  }
  writeCookie(key, value)
}

export function readCheckinId() {
  return readStored(CHECKIN_ID_KEY)
}

export function saveCheckinId(id: string) {
  writeStored(CHECKIN_ID_KEY, id)
}

function CheckinBoard() {
  const deviceId = useDeviceId()
  const zone = fanZones[0]
  const [myId, setMyId] = useState(readCheckinId)
  const [rows, setRows] = useState<CheckinRow[]>([])
  const [total, setTotal] = useState(0)
  const [myStreak, setMyStreak] = useState(0)
  const [checkedToday, setCheckedToday] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [bindOpen, setBindOpen] = useState(false)
  const [bindValue, setBindValue] = useState('')
  const punching = useRef(false)

  const apply = (data: ApiResponse) => {
    setRows(Array.isArray(data.items) ? (data.items as CheckinRow[]) : [])
    setTotal(Number(data.total || 0))
    setMyStreak(Number(data.myStreak || 0))
    setCheckedToday(Boolean(data.myCheckedToday))
  }

  const load = useCallback(async () => {
    try {
      const data = await callApi('checkin_board', { id: readCheckinId() })
      // 打卡请求还没回来时不要用旧数据覆盖状态，否则按钮会重新可点
      if (punching.current) return
      apply(data)
    } catch {
      setMsg('打卡榜加载失败，请稍后刷新')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const punch = async () => {
    // 连点时 disabled 还没生效，这里用同步锁挡住第二次请求，否则会多发一个专属 ID
    if (punching.current) return
    punching.current = true
    setBusy(true)
    setMsg('')
    try {
      const data = await callApi('checkin_punch', {
        device_id: deviceId,
        id: readCheckinId(),
      })
      const id = String(data.id || '')
      if (id) {
        saveCheckinId(id)
        setMyId(id)
      }
      apply(data)
      setMsg(data.inserted ? '打卡成功，明天记得再来' : '今天已经打过卡了')
    } catch (e) {
      setMsg(e instanceof Error ? e.message : '打卡失败，请稍后重试')
    } finally {
      punching.current = false
      setBusy(false)
    }
  }

  const bind = async () => {
    const id = bindValue.trim().toLowerCase()
    if (!/^fox\d{6}$/.test(id)) {
      setMsg('专属 ID 是 fox 加 6 位数字，例如 fox000001')
      return
    }
    setBusy(true)
    setMsg('')
    try {
      const data = await callApi('checkin_board', { id })
      saveCheckinId(id)
      setMyId(id)
      apply(data)
      setBindOpen(false)
      setBindValue('')
      setMsg(
        data.myKnown === false
          ? `已绑定 ${id}，这个 ID 还没有打卡记录，今天打一次就开始累计`
          : '已绑定这个专属 ID，之后打卡都记在它名下',
      )
    } catch (e) {
      setMsg(e instanceof Error ? e.message : '绑定失败，请稍后重试')
    } finally {
      setBusy(false)
    }
  }

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(myId)
      setMsg('专属 ID 已复制，换设备时粘贴就能接上')
    } catch {
      setMsg('复制失败，长按上面的 ID 手动复制即可')
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-ink-2/40 p-4 md:p-6">
      <ZoneHead
        index={zone.index}
        en={zone.en}
        label={zone.label}
        desc={zone.desc}
        badge={`今日 ${total} 人`}
      />

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void punch()}
          disabled={busy || checkedToday}
          className="btn-primary btn-sm"
        >
          {busy ? '打卡中…' : checkedToday ? '今日已打卡' : '今日打卡'}
        </button>
        <button
          type="button"
          onClick={() => {
            setBindOpen((open) => !open)
            setMsg('')
          }}
          className="rounded-lg border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:text-cream"
        >
          换设备了？输入已有 ID
        </button>
      </div>

      {myId ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand/30 bg-brand/10 px-3 py-2">
          <span className="text-[11px] text-muted">你的专属 ID</span>
          <span className="font-mono text-[13px] tracking-wider text-brand-deep">{myId}</span>
          <button
            type="button"
            onClick={() => void copyId()}
            className="text-[11px] text-muted underline-offset-4 hover:text-cream hover:underline"
          >
            复制
          </button>
        </div>
      ) : (
        <p className="mt-3 text-[11px] leading-5 text-muted">
          点「今日打卡」就会自动分到一个专属 ID，记住它，换手机或换浏览器时输入它就能接着算连续天数。
        </p>
      )}

      {bindOpen ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            value={bindValue}
            onChange={(event) => setBindValue(event.target.value)}
            maxLength={9}
            placeholder="粘贴你的专属 ID，如 fox000001"
            aria-label="已有专属 ID"
            className="min-h-10 flex-1 rounded-xl border border-line bg-white/70 px-3 font-mono text-[12px] text-cream outline-none transition-colors placeholder:font-sans placeholder:text-muted/70 focus:border-brand"
          />
          <button
            type="button"
            onClick={() => void bind()}
            disabled={busy}
            className="rounded-lg border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:text-cream disabled:opacity-50"
          >
            绑定
          </button>
        </div>
      ) : null}

      <p className="mt-2 text-[11px] leading-5 text-muted">
        {checkedToday
          ? `你已连续打卡 ${myStreak} 天，明天记得再来。`
          : myStreak > 0
            ? `今天还没打卡，断签会从 1 重新计算（上次连续 ${myStreak} 天）。`
            : '每人每天只记一次，中间断一天，连续天数就从 1 重新开始；ID 只是记号，不涉及积分。'}
      </p>
      {msg ? <p className="mt-1 text-[11px] text-brand">{msg}</p> : null}

      <div className="mt-4">
        {loading ? (
          <p className="font-mono text-[11px] text-muted">加载中…</p>
        ) : rows.length === 0 ? (
          <p className="text-[13px] text-muted">今天还没有人打卡，来做第一个吧。</p>
        ) : (
          <ul className="divide-y divide-line/70">
            {rows.slice(0, 20).map((row, index) => (
              <li key={`${row.label}-${index}`} className="flex items-center gap-3 py-2">
                <span className="w-6 font-mono text-[10px] text-brand">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="flex-1 truncate font-mono text-[11px] text-cream">
                  {row.mine && myId ? myId : row.label}
                  {row.mine ? <span className="ml-1.5 rounded-full bg-brand/15 px-1.5 py-0.5 text-[9px]">我</span> : null}
                </span>
                {row.streak > 1 ? (
                  <span className="rounded-full border border-brand/40 px-2 py-0.5 font-mono text-[9px] text-brand">
                    连续 {row.streak} 天
                  </span>
                ) : null}
                <span className="font-mono text-[10px] text-muted">{row.time}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export function ContentZones() {
  const { items: creations, loading: creationLoading } = useZoneItems('creation')
  return (
    <section id="zones" className="scroll-mt-20 border-t border-line md:scroll-mt-24">
      <div className="mx-auto max-w-6xl px-5 py-14 md:px-8 md:py-20">
        <p className="font-mono text-[10px] tracking-[0.24em] text-brand">{zoneSection.tag}</p>
        <h2 className="mt-4 font-display text-3xl leading-snug md:text-4xl">
          {zoneSection.titleLead}
          <br className="md:hidden" />
          {zoneSection.titleTail}
        </h2>
        <p className="mt-3 max-w-xl text-[13px] leading-6 text-muted">
          {filing.enabled ? filing.zoneDesc : zoneSection.desc}
        </p>

        <div className="mt-8 space-y-4">
          {adminZones.map((zone) => (
            <div
              key={zone.key}
              className={
                zone.key === 'notice'
                  ? 'rounded-2xl border border-brand/45 bg-brand/[0.07] p-4 shadow-[0_2px_18px_rgba(255,155,179,0.16)] md:p-5'
                  : undefined
              }
            >
              <ZoneBlock category={zone.key} />
            </div>
          ))}
        </div>

        {filing.enabled ? null : (
          <div className="mt-4">
            <CheckinBoard />
          </div>
        )}

        <div className="mt-4 rounded-2xl border border-line bg-ink-2/40 p-4 md:p-6">
          <ZoneHead
            index={fanZones[1].index}
            en={fanZones[1].en}
            label={fanZones[1].label}
            desc={filing.enabled ? filing.creationDesc : fanZones[1].desc}
            badge={filing.enabled ? undefined : zoneSection.pendingNote}
            action={filing.enabled ? undefined : { href: '#/creation', label: zoneSection.creationCta }}
          />
          {creationLoading ? (
            <p className="mt-4 font-mono text-[11px] text-muted">加载中…</p>
          ) : creations.length === 0 ? (
            <p className="mt-4 text-[13px] text-muted">
              {filing.enabled ? filing.emptyFan : zoneSection.emptyFan}
            </p>
          ) : (
            <CreationGrid items={creations.slice(0, 9)} />
          )}
        </div>
      </div>
    </section>
  )
}

type PendingCreation = {
  id: number
  nickname: string
  kind: string
  note: string
  contact: string
  file_path: string
  xhs_url: string
  douyin_url: string
  other_url: string
  created_at: string
}

type HistoryItem = PendingCreation & {
  status: string
  reject_reason: string
  reviewed_at: string
}

type PendingRedemption = {
  id: number
  nickname: string
  item_label: string
  cost: number
  contact: string
  status: string
  created_at: string
}

type RewardItemAdmin = {
  key: string
  label: string
  cost: number
  hint: string
  badge: string
  enabled: boolean
  sort: number
}

export function AdminReviewPanel({ token }: { token: string }) {
  const [creations, setCreations] = useState<PendingCreation[]>([])
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [redemptions, setRedemptions] = useState<PendingRedemption[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [aiTips, setAiTips] = useState<Record<number, string>>({})
  const [aiBusyId, setAiBusyId] = useState<number | null>(null)
  const [report, setReport] = useState('')
  const [reportBusy, setReportBusy] = useState(false)
  const [rewardDraft, setRewardDraft] = useState<RewardItemAdmin[]>([])
  const [rewardBusy, setRewardBusy] = useState(false)
  const [rewardMsg, setRewardMsg] = useState('')
  const [panel, setPanel] = useState<'review' | 'redeem' | 'settings' | 'logs'>('review')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [c, h, r, rw] = await Promise.all([
        callApi('admin_pending', { admin_token: token }),
        callApi('admin_history', { admin_token: token }),
        callApi('admin_redemptions', { admin_token: token }),
        callApi('admin_rewards', { admin_token: token }),
      ])
      setCreations(Array.isArray(c.items) ? (c.items as PendingCreation[]) : [])
      setHistory(Array.isArray(h.items) ? (h.items as HistoryItem[]) : [])
      setRedemptions(Array.isArray(r.items) ? (r.items as PendingRedemption[]) : [])
      setRewardDraft(Array.isArray(rw.items) ? (rw.items as RewardItemAdmin[]) : [])
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void load()
  }, [load])

  const review = async (id: number, decision: 'approve' | 'reject') => {
    let reason = ''
    if (decision === 'reject') {
      const input = window.prompt('驳回理由（可留空，会通知投稿人）')
      if (input === null) return
      reason = input.trim()
    }
    setBusyId(id)
    try {
      const result = await callApi('admin_review', { admin_token: token, id, decision, reason })
      if (decision === 'approve') {
        const reward = Number(result.reward) || 0
        setMessage(reward > 0 ? `已通过，投稿人 +${reward} 积分` : '该投稿已被其他管理员处理')
      } else {
        setMessage('已驳回，已通知投稿人')
      }
      setCreations((prev) => prev.filter((item) => item.id !== id))
      const fresh = await callApi('admin_history', { admin_token: token })
      setHistory(Array.isArray(fresh.items) ? (fresh.items as HistoryItem[]) : [])
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '操作失败')
    } finally {
      setBusyId(null)
    }
  }

  const unpublish = async (id: number) => {
    const input = window.prompt('下架理由（可留空，会通知投稿人并扣回 20 积分）')
    if (input === null) return
    setBusyId(id)
    try {
      const result = await callApi('admin_unpublish', { admin_token: token, id, reason: input.trim() })
      setMessage(`已下架${Number(result.deducted) > 0 ? '，并扣回 20 积分' : ''}`)
      const [h, c] = await Promise.all([
        callApi('admin_history', { admin_token: token }),
        callApi('admin_pending', { admin_token: token }),
      ])
      setHistory(Array.isArray(h.items) ? (h.items as HistoryItem[]) : [])
      setCreations(Array.isArray(c.items) ? (c.items as PendingCreation[]) : [])
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '操作失败')
    } finally {
      setBusyId(null)
    }
  }

  const completeRedemption = async (id: number) => {
    setBusyId(id)
    try {
      await callApi('admin_complete_redemption', { admin_token: token, id })
      setRedemptions((prev) => prev.filter((item) => item.id !== id))
      setMessage('已标记为发放')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '操作失败')
    } finally {
      setBusyId(null)
    }
  }

  const updateReward = (key: string, patch: Partial<RewardItemAdmin>) => {
    setRewardDraft((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)))
  }

  const saveRewards = async () => {
    setRewardBusy(true)
    setRewardMsg('')
    try {
      await callApi('admin_rewards_save', { admin_token: token, items: rewardDraft })
      setRewardMsg('已保存，粉丝端刷新后立即生效')
    } catch (e) {
      setRewardMsg(e instanceof Error ? e.message : '保存失败')
    } finally {
      setRewardBusy(false)
    }
  }

  const aiReview = async (id: number) => {
    setAiBusyId(id)
    try {
      const data = await callApi('ai', { mode: 'review', admin_token: token, id })
      setAiTips((prev) => ({ ...prev, [id]: String(data.result || '') }))
    } catch (e) {
      setAiTips((prev) => ({ ...prev, [id]: e instanceof Error ? e.message : 'AI 预审失败' }))
    } finally {
      setAiBusyId(null)
    }
  }

  const genReport = async () => {
    setReportBusy(true)
    try {
      const data = await callApi('ai', { mode: 'report', admin_token: token })
      setReport(String(data.result || ''))
    } catch (e) {
      setReport(e instanceof Error ? e.message : '生成失败，稍后再试')
    } finally {
      setReportBusy(false)
    }
  }

  return (
    <div className="mt-6 space-y-5">
      {message ? (
        <p className="rounded-xl border border-brand/30 bg-brand/10 px-4 py-3 text-xs leading-5 text-brand-deep">{message}</p>
      ) : null}

      <div className="flex gap-1 overflow-x-auto rounded-full border border-line bg-white/60 p-1 text-xs">
        {(
          [
            ['review', `待审核${creations.length ? ` ${creations.length}` : ''}`],
            ['redeem', `兑换${redemptions.length ? ` ${redemptions.length}` : ''}`],
            ['settings', '设置'],
            ['logs', '记录'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setPanel(key)}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 transition-colors ${
              panel === key ? 'bg-brand text-white shadow-[0_2px_8px_rgba(230,122,148,0.28)]' : 'text-muted hover:bg-brand/10 hover:text-cream'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <section className={`rounded-2xl border border-line bg-white/70 p-5 md:p-6 ${panel === 'review' ? '' : 'hidden'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base">二创投稿审核</h2>
          <button type="button" onClick={() => void load()} className="text-xs text-muted underline-offset-4 hover:text-cream hover:underline">
            刷新
          </button>
        </div>
        <p className="mt-1 text-[11px] text-muted">通过后立即展示在首页「二创投稿」分区，并给投稿人 +{pointsRules.creation} 积分。</p>
        {loading ? (
          <p className="mt-4 font-mono text-[11px] text-muted">加载中…</p>
        ) : creations.length === 0 ? (
          <p className="mt-4 text-[13px] text-muted">暂无待审核投稿。</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {creations.map((item) => (
              <li key={item.id} className="rounded-xl border border-line bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] text-cream">
                      @{item.nickname} <span className="text-[11px] text-muted">· {item.kind}</span>
                    </p>
                    {item.note ? <p className="mt-1 line-clamp-2 text-[12px] leading-5 text-muted">{item.note}</p> : null}
                    <p className="mt-1 text-[11px] text-muted">
                      联系方式：{item.contact || '未填写'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-3 text-[11px]">
                      {item.xhs_url ? (
                        <a href={cleanUrl(item.xhs_url)} target="_blank" rel="noreferrer" className="text-brand underline-offset-2 hover:underline">
                          小红书链接
                        </a>
                      ) : null}
                      {item.douyin_url ? (
                        <a href={cleanUrl(item.douyin_url)} target="_blank" rel="noreferrer" className="text-brand underline-offset-2 hover:underline">
                          抖音链接
                        </a>
                      ) : null}
                      {item.other_url ? (
                        <a href={cleanUrl(item.other_url)} target="_blank" rel="noreferrer" className="text-brand underline-offset-2 hover:underline">
                          其他平台链接
                        </a>
                      ) : null}
                      {item.file_path ? (
                        <a
                          href={`https://666f-fox-station-d9gzkxmycd5dabe06-1531629085.tcb.qcloud.la/${item.file_path}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-brand underline-offset-2 hover:underline"
                        >
                          作品文件
                        </a>
                      ) : null}
                    </div>
                    <div className="mt-2">
                      <button
                        type="button"
                        disabled={aiBusyId === item.id}
                        onClick={() => void aiReview(item.id)}
                        className="text-[11px] text-brand underline-offset-4 hover:underline disabled:opacity-60"
                      >
                        {aiBusyId === item.id ? 'AI 预审中…' : 'AI 预审'}
                      </button>
                      {aiTips[item.id] ? (
                        <pre className="mt-2 whitespace-pre-wrap rounded-lg border border-line bg-ink/5 p-3 font-sans text-[11px] leading-5 text-muted">
                          {aiTips[item.id]}
                        </pre>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void review(item.id, 'approve')}
                      className="rounded-full bg-brand px-4 py-1.5 text-xs text-white disabled:opacity-60"
                    >
                      通过
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void review(item.id, 'reject')}
                      className="rounded-full border border-line px-4 py-1.5 text-xs text-muted disabled:opacity-60"
                    >
                      驳回
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`rounded-2xl border border-line bg-white/70 p-5 md:p-6 ${panel === 'settings' ? '' : 'hidden'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base">AI 运营周报</h2>
          <button
            type="button"
            disabled={reportBusy}
            onClick={() => void genReport()}
            className="rounded-full border border-line px-3 py-1 text-xs text-muted disabled:opacity-60"
          >
            {reportBusy ? '生成中…' : '生成最近 7 天周报'}
          </button>
        </div>
        <p className="mt-1 text-[11px] text-muted">根据最近 7 天投稿、打卡、兑换数据自动生成，仅作参考。</p>
        {report ? (
          <pre className="mt-3 whitespace-pre-wrap font-sans text-[12px] leading-6 text-muted">{report}</pre>
        ) : null}
      </section>

      <section className={`rounded-2xl border border-line bg-white/70 p-5 md:p-6 ${panel === 'logs' ? '' : 'hidden'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base">审核记录</h2>
          <button type="button" onClick={() => void load()} className="text-xs text-muted underline-offset-4 hover:text-cream hover:underline">
            刷新
          </button>
        </div>
        <p className="mt-1 text-[11px] text-muted">最近 30 条已通过/已驳回记录。已通过的作品可以下架，下架会扣回 20 积分。</p>
        {loading ? (
          <p className="mt-4 font-mono text-[11px] text-muted">加载中…</p>
        ) : history.length === 0 ? (
          <p className="mt-4 text-[13px] text-muted">暂无审核记录。</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {history.map((item) => (
              <li key={item.id} className="rounded-xl border border-line bg-white px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] text-cream">
                    @{item.nickname}
                    <span className={`ml-2 rounded-full px-1.5 py-0.5 font-mono text-[9px] ${item.status === 'approved' ? 'bg-brand/15 text-brand' : 'bg-line text-muted'}`}>
                      {item.status === 'approved' ? '已通过' : '已驳回'}
                    </span>
                  </span>
                  {item.status === 'approved' ? (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void unpublish(item.id)}
                      className="rounded-full border border-line px-3 py-1 text-[11px] text-muted disabled:opacity-60"
                    >
                      下架
                    </button>
                  ) : null}
                </div>
                {item.reject_reason ? (
                  <p className="mt-1 text-[11px] leading-5 text-muted">理由：{item.reject_reason}</p>
                ) : null}
                <p className="mt-1 font-mono text-[9px] text-muted">
                  {String(item.reviewed_at || '').slice(0, 16).replace('T', ' ')}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`rounded-2xl border border-line bg-white/70 p-5 md:p-6 ${panel === 'settings' ? '' : 'hidden'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base">兑换档位与积分价格</h2>
            <p className="mt-1 text-[11px] text-muted">名称、所需积分、说明由管理组填写，保存后粉丝端立即生效。</p>
          </div>
          <button
            type="button"
            onClick={() => void saveRewards()}
            disabled={rewardBusy || rewardDraft.length === 0}
            className="btn-primary btn-sm"
          >
            {rewardBusy ? '保存中…' : '保存档位'}
          </button>
        </div>
        {rewardMsg ? <p className="mt-2 text-[11px] text-brand">{rewardMsg}</p> : null}
        {loading ? (
          <p className="mt-4 font-mono text-[11px] text-muted">加载中…</p>
        ) : (
          <div className="mt-4 space-y-2">
            {rewardDraft.map((item) => (
              <div
                key={item.key}
                className="grid gap-2 rounded-xl border border-line bg-white px-3 py-2.5 sm:grid-cols-[1.3fr_0.6fr_1.4fr_0.7fr_auto] sm:items-end"
              >
                <label className="block">
                  <span className="mb-1 block font-mono text-[9px] text-muted">名称 · {item.key}</span>
                  <input
                    value={item.label}
                    maxLength={30}
                    onChange={(e) => updateReward(item.key, { label: e.target.value })}
                    className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] text-cream outline-none focus:border-brand"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block font-mono text-[9px] text-muted">所需积分</span>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={item.cost}
                    onChange={(e) => updateReward(item.key, { cost: Number(e.target.value) })}
                    className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] text-cream outline-none focus:border-brand"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block font-mono text-[9px] text-muted">说明</span>
                  <input
                    value={item.hint}
                    maxLength={40}
                    placeholder="如：单份尝鲜"
                    onChange={(e) => updateReward(item.key, { hint: e.target.value })}
                    className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] text-cream outline-none focus:border-brand"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block font-mono text-[9px] text-muted">角标</span>
                  <input
                    value={item.badge}
                    maxLength={10}
                    placeholder="如：最划算"
                    onChange={(e) => updateReward(item.key, { badge: e.target.value })}
                    className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] text-cream outline-none focus:border-brand"
                  />
                </label>
                <label className="flex items-center gap-1.5 pb-2 text-[11px] text-muted">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={(e) => updateReward(item.key, { enabled: e.target.checked })}
                  />
                  上架
                </label>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={`rounded-2xl border border-line bg-white/70 p-5 md:p-6 ${panel === 'redeem' ? '' : 'hidden'}`}>
        <h2 className="font-display text-base">积分兑换待发放</h2>
        <p className="mt-1 text-[11px] text-muted">粉丝提交兑换后在这里处理，发放完成点「已发放」。</p>
        {loading ? (
          <p className="mt-4 font-mono text-[11px] text-muted">加载中…</p>
        ) : redemptions.length === 0 ? (
          <p className="mt-4 text-[13px] text-muted">暂无待发放兑换。</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {redemptions.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3">
                <span className="text-[13px] text-cream">
                  @{item.nickname} · {item.item_label}
                  <span className="ml-2 font-mono text-[11px] text-muted">{item.cost} 分</span>
                  <span className="ml-2 block text-[11px] text-muted">联系方式：{item.contact || '未填写'}</span>
                </span>
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => void completeRedemption(item.id)}
                  className="rounded-full border border-line px-4 py-1.5 text-xs text-muted disabled:opacity-60"
                >
                  已发放
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export function AdminUploadPage() {
  const [token, setToken] = useState(() => {
    try {
      return sessionStorage.getItem('xl-admin-token') || ''
    } catch {
      return ''
    }
  })
  const [authed, setAuthed] = useState(() => Boolean(token))
  const [password, setPassword] = useState('')
  const [gateError, setGateError] = useState('')
  const [logging, setLogging] = useState(false)
  const [category, setCategory] = useState(adminZones[0].key)
  const [files, setFiles] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [nickname, setNickname] = useState('管理组')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<'idle' | 'submitting' | 'done'>('idle')
  const [progress, setProgress] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const zone = adminZones.find((z) => z.key === category) || adminZones[0]
  const isVideo = zone.media === 'video'
  const { items: published, reload: reloadPublished } = useZoneItems(category)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url))
    }
    // 只在卸载时回收一次，previews 变化不重复触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const login = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!password.trim()) {
      setGateError(uploadGate.error)
      return
    }
    setLogging(true)
    setGateError('')
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'admin_login', password: password.trim() }),
      })
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null
      if (!res.ok || !data?.ok) throw new Error(data?.error || uploadGate.error)
      try {
        sessionStorage.setItem('xl-admin-token', password.trim())
      } catch {
        // ignore
      }
      setToken(password.trim())
      setAuthed(true)
      setPassword('')
    } catch (err) {
      setGateError(err instanceof Error ? err.message : uploadGate.error)
    } finally {
      setLogging(false)
    }
  }

  const logout = () => {
    try {
      sessionStorage.removeItem('xl-admin-token')
    } catch {
      // ignore
    }
    setToken('')
    setAuthed(false)
  }

  const clearFile = () => {
    previews.forEach((url) => URL.revokeObjectURL(url))
    setFiles([])
    setPreviews([])
    if (inputRef.current) inputRef.current.value = ''
  }

  const removeFile = (index: number) => {
    setPreviews((prev) => {
      const target = prev[index]
      if (target) URL.revokeObjectURL(target)
      return prev.filter((_, i) => i !== index)
    })
    setFiles((prev) => prev.filter((_, i) => i !== index))
  }

  const switchZone = (key: string) => {
    setCategory(key)
    clearFile()
    setTitle('')
    setNote('')
    setErrors({})
    setStatus('idle')
  }

  const pickFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return
    const picked = Array.from(list)
    if (isVideo) {
      const f = picked[0]
      if (!f.type.startsWith('video/')) {
        setErrors((prev) => ({ ...prev, file: '该分区只支持视频文件' }))
        return
      }
      if (f.size > VIDEO_MAX) {
        setErrors((prev) => ({ ...prev, file: '视频不超过 100MB' }))
        return
      }
      setErrors((prev) => {
        const next = { ...prev }
        delete next.file
        return next
      })
      clearFile()
      setFiles([f])
      setPreviews([URL.createObjectURL(f)])
      return
    }

    // 图片分区：支持一次选多张，自动跳过非图片与超过 10MB 的文件
    const valid: File[] = []
    let skipped = 0
    picked.forEach((f) => {
      if (!f.type.startsWith('image/') || f.size > 10 * 1024 * 1024) {
        skipped += 1
        return
      }
      valid.push(f)
    })
    if (valid.length === 0) {
      setErrors((prev) => ({ ...prev, file: `${uploadPage.errors.photoType}（单张不超过 10MB）` }))
      return
    }
    setErrors((prev) => {
      const next = { ...prev }
      delete next.file
      if (skipped > 0) next.file = `已跳过 ${skipped} 个不符合要求的文件`
      return next
    })
    setFiles(valid)
    setPreviews(valid.map((f) => URL.createObjectURL(f)))
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    // 通知、夸夸榜支持纯图、纯文字或图文一起；其它图片分区必须选图
    if (isVideo) {
      if (files.length === 0) errs.file = '请选择视频文件'
    } else if (zone.hasText) {
      if (files.length === 0 && !title.trim() && !note.trim()) errs.file = '请填写文字或选择图片，至少填一项'
    } else if (files.length === 0) {
      errs.file = '请选择图片文件'
    }
    setErrors(errs)
    if (Object.keys(errs).length > 0) return
    setStatus('submitting')
    try {
      if (files.length === 0) {
        await callApi('upload', {
          admin_token: token,
          category,
          nickname: nickname.trim() || '管理组',
          title: title.trim(),
          note: note.trim(),
          file_path: '',
          thumb_path: '',
          file_size: 0,
        })
      }
      for (let i = 0; i < files.length; i += 1) {
        if (files.length > 1) setProgress(`上传中 ${i + 1}/${files.length}…`)
        const uploaded = await uploadPhoto(files[i], { purpose: 'admin', category, adminToken: token })
        await callApi('upload', {
          admin_token: token,
          category,
          nickname: nickname.trim() || '管理组',
          title: title.trim(),
          note: note.trim(),
          file_path: uploaded.file_path,
          thumb_path: uploaded.thumb_path,
          file_size: uploaded.size,
        })
      }
      setProgress('')
      setStatus('done')
      await reloadPublished()
    } catch (err) {
      setProgress('')
      setStatus('idle')
      setErrors({ submit: err instanceof Error ? err.message : '上传失败，请重试' })
    }
  }

  const deleteItem = async (item: ZoneItem) => {
    const label = item.title || item.note || '这条内容'
    if (!window.confirm(`确定删除「${label}」吗？删除后无法恢复。`)) return
    setDeletingId(item.id)
    try {
      await callApi('admin_delete', { admin_token: token, id: item.id })
      await reloadPublished()
    } catch (err) {
      setErrors((prev) => ({ ...prev, submit: err instanceof Error ? err.message : '删除失败，请重试' }))
    } finally {
      setDeletingId(null)
    }
  }

  const resetForm = () => {
    clearFile()
    setTitle('')
    setNote('')
    setErrors({})
    setStatus('idle')
    window.scrollTo(0, 0)
  }

  if (!authed) {
    return (
      <div className="grain grid min-h-screen place-items-center bg-ink px-5 text-cream">
        <form onSubmit={login} className="w-full max-w-sm rounded-2xl border border-line bg-ink-2 p-7">
          <p className="font-mono text-[10px] tracking-[0.28em] text-brand">{uploadGate.badge}</p>
          <h1 className="mt-2 font-display text-2xl">{uploadGate.title}</h1>
          <p className="mt-2 text-xs leading-5 text-muted">{uploadGate.desc}</p>
          <label className="field-label mt-6" htmlFor="upload-password">
            {uploadGate.passwordLabel}
          </label>
          <input
            id="upload-password"
            type="password"
            className="field-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={uploadGate.passwordPlaceholder}
            autoFocus
          />
          {gateError ? <p className="mt-2 text-xs text-[#e85c75]">{gateError}</p> : null}
          <button type="submit" className="btn-primary mt-4 w-full" disabled={logging}>
            {logging ? '验证中…' : uploadGate.submit}
          </button>
          <p className="mt-3 text-[11px] leading-5 text-muted">{uploadGate.hint}</p>
          <div className="mt-4 flex flex-col gap-2 text-xs">
            <a href="#/creation" className="text-brand underline-offset-4 hover:underline">
              {uploadGate.toCreation}
            </a>
            <a href="#/" className="text-muted underline-offset-4 hover:text-cream hover:underline">
              {uploadGate.back}
            </a>
          </div>
        </form>
      </div>
    )
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line/70 bg-ink/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 md:px-8">
          <a href="#/" className="flex items-center gap-2.5" aria-label="返回首页">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand font-display text-lg font-bold text-brand-ink">
              狸
            </span>
            <span className="leading-tight">
              <span className="block font-display text-[15px] tracking-wide">{site.name}</span>
              <span className="block font-mono text-[10px] tracking-[0.18em] text-muted">MANAGEMENT</span>
            </span>
          </a>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                // 站内跳转才回退，直接打开本页时回到后台，避免退到空白页
                const fromSite = (() => {
                  try {
                    return document.referrer.startsWith(window.location.origin)
                  } catch {
                    return false
                  }
                })()
                if (fromSite) window.history.back()
                else window.location.hash = '#/admin'
              }}
              className="btn-ghost btn-sm"
            >
              ← 返回上一页
            </button>
            <button type="button" onClick={logout} className="btn-ghost btn-sm">
              退出管理
            </button>
            <a href="#/" className="btn-ghost btn-sm">
              {uploadPage.backHome}
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20 pt-10 md:px-8 md:pt-14">
        <p className="font-mono text-[10px] tracking-[0.24em] text-brand">{uploadPage.tag}</p>
        <h1 className="mt-4 font-display text-3xl leading-snug md:text-4xl">
          {uploadPage.titleLead}
          <br className="sm:hidden" />
          {uploadPage.titleTail}
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-6 text-muted">{uploadPage.desc}</p>

        <ol className="mt-7 grid grid-cols-3 gap-2 rounded-2xl border border-line bg-ink-2/50 p-2 text-center">
          {uploadPage.steps.map((step, index) => (
            <li key={step} className="rounded-xl px-2 py-3">
              <span className="font-mono text-[10px] tracking-[0.14em] text-brand">0{index + 1}</span>
              <p className="mt-1 text-xs text-cream">{step}</p>
            </li>
          ))}
        </ol>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          {status === 'done' ? (
            <div className="rise rounded-2xl border border-brand/40 bg-ink-2 p-6 text-center md:p-10">
              <h2 className="font-display text-2xl">已发布到「{zone.label}」</h2>
              <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-muted">
                内容已经上传并立即展示在首页对应分区，可以去首页确认效果。
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <button type="button" onClick={resetForm} className="btn-primary">
                  继续上传
                </button>
                <a href="#/" className="btn-ghost">
                  回到首页
                </a>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="rounded-2xl border border-line bg-ink-2 p-5 md:p-7">
              <div>
                <span className="field-label" id="zone-label">
                  {uploadPage.categoryLabel}
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-labelledby="zone-label">
                  {adminZones.map((z) => (
                    <button
                      key={z.key}
                      type="button"
                      onClick={() => switchZone(z.key)}
                      aria-pressed={category === z.key}
                      className={`rounded-lg border px-3 py-2.5 text-left text-[13px] transition-colors ${
                        category === z.key
                          ? 'border-brand/60 bg-brand/15 text-cream'
                          : 'border-line text-muted hover:text-cream'
                      }`}
                    >
                      <span className="block font-mono text-[9px] tracking-[0.16em] text-brand">{z.index}</span>
                      {z.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[11px] leading-5 text-muted">{zone.desc}</p>
              </div>

              <div className="mt-5">
                <label htmlFor="zone-nickname" className="field-label">
                  署名
                </label>
                <input
                  id="zone-nickname"
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  maxLength={12}
                  className="field-input"
                  placeholder="默认：管理组"
                />
              </div>

              {zone.hasText ? (
                <div className="mt-5">
                  <label htmlFor="zone-title" className="field-label">
                    {uploadPage.titleLabel}
                  </label>
                  <input
                    id="zone-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={40}
                    className="field-input"
                    placeholder={uploadPage.titlePlaceholder}
                  />
                  {errors.title ? <p className="mt-1.5 text-xs text-[#e85c75]">{errors.title}</p> : null}
                </div>
              ) : null}

              <div className="mt-5">
                <span className="field-label">
                  {isVideo ? '视频文件' : '图片文件'}{' '}
                  {zone.hasText ? (
                    <span className="font-normal text-muted">（选填）</span>
                  ) : (
                    <span className="text-brand">*</span>
                  )}
                </span>
                {files.length > 0 ? (
                  <div className="rounded-xl border border-line bg-ink p-4">
                    <div className={isVideo ? 'flex items-center gap-4' : 'grid grid-cols-3 gap-2.5 sm:grid-cols-4'}>
                      {files.map((f, i) => (
                        <div key={`${f.name}-${i}`} className={isVideo ? 'flex min-w-0 flex-1 items-center gap-4' : 'relative'}>
                          {isVideo ? (
                            <video src={previews[i]} muted playsInline preload="metadata" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
                          ) : (
                            <img src={previews[i]} alt="待上传预览" className="aspect-square w-full rounded-lg object-cover" />
                          )}
                          <div className={isVideo ? 'min-w-0 flex-1' : 'mt-1.5'}>
                            <p className="truncate text-[12px] text-cream">{f.name}</p>
                            <p className="mt-0.5 font-mono text-[10px] text-muted">{(f.size / 1024 / 1024).toFixed(2)} MB</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFile(i)}
                            className={
                              isVideo
                                ? 'btn-ghost btn-sm shrink-0'
                                : 'absolute right-1 top-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white/90'
                            }
                          >
                            移除
                          </button>
                        </div>
                      ))}
                    </div>
                    {!isVideo ? (
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <p className="text-[11px] text-muted">已选 {files.length} 张，将按顺序依次上传</p>
                        <button type="button" onClick={clearFile} className="btn-ghost btn-sm shrink-0">
                          全部移除
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <label className="flex min-h-[150px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-ink px-4 py-6 text-center transition-colors hover:border-[#e8b8bf]">
                    <span className="text-sm text-cream">{isVideo ? '点击选择视频' : '点击选择图片（可多选）'}</span>
                    <span className="text-[11px] text-muted">
                      {isVideo ? 'MP4 / WebM / MOV · 不超过 100MB' : 'JPG / PNG / WebP · 单张不超过 10MB'}
                    </span>
                    <input
                      ref={inputRef}
                      type="file"
                      accept={isVideo ? 'video/*' : 'image/*'}
                      multiple={!isVideo}
                      className="sr-only"
                      onChange={(e: ChangeEvent<HTMLInputElement>) => pickFiles(e.target.files)}
                    />
                  </label>
                )}
                {errors.file ? <p className="mt-1.5 text-xs text-[#e85c75]">{errors.file}</p> : null}
              </div>

              <div className="mt-5">
                <label htmlFor="zone-note" className="field-label">
                  {zone.hasText ? '正文' : '一句话说明'}{' '}
                  <span className="font-normal text-muted">（选填）</span>
                </label>
                <textarea
                  id="zone-note"
                  rows={3}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="field-input"
                  placeholder={zone.hasText ? '写清楚内容，粉丝会在卡片上看到…' : '比如拍摄场次、想对她说的话…'}
                />
              </div>

              <div className="mt-6 border-t border-line pt-5">
                {errors.submit ? <p className="mb-3 text-center text-xs text-[#e85c75]">{errors.submit}</p> : null}
                <button type="submit" disabled={status === 'submitting'} className="btn-primary w-full disabled:opacity-60">
                  {status === 'submitting' ? progress || '上传中…' : '上传并发布'}
                </button>
                <p className="mt-3 text-center text-[11px] leading-5 text-muted">{uploadPage.publishNote}</p>
              </div>
            </form>
          )}

          <aside className="space-y-4">
            <div className="rounded-2xl border border-line bg-ink-2 p-5">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] tracking-[0.2em] text-muted">已发布 · {zone.label}</p>
                <span className="font-mono text-[10px] text-muted">{published.length} 条</span>
              </div>
              {published.length === 0 ? (
                <p className="mt-3 text-[12px] text-muted">这个分区还没有内容</p>
              ) : (
                <ul className="mt-3 max-h-96 space-y-2 overflow-y-auto pr-1">
                  {published.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 rounded-lg border border-line/60 bg-ink p-2">
                      {item.kind === 'video' ? (
                        <video
                          src={item.file_url}
                          muted
                          preload="metadata"
                          poster={item.thumb_url || undefined}
                          className="h-12 w-12 shrink-0 rounded-lg bg-black object-cover"
                        />
                      ) : (
                        <img
                          src={item.thumb_url || item.file_url}
                          alt=""
                          loading="lazy"
                          className="h-12 w-12 shrink-0 rounded-lg object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] text-cream">{item.title || item.note || '未命名'}</p>
                        <p className="mt-0.5 font-mono text-[10px] text-muted">
                          {formatDate(item.published_at || item.created_at)} · @{item.nickname}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => void deleteItem(item)}
                        className="shrink-0 rounded-full border border-[#e85c75]/50 px-2.5 py-1 text-[11px] text-[#e85c75] transition-colors hover:bg-[#e85c75]/10 disabled:opacity-50"
                      >
                        {deletingId === item.id ? '删除中…' : '删除'}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-2xl border border-line bg-ink-2 p-5">
              <p className="font-mono text-[10px] tracking-[0.2em] text-muted">分区说明</p>
              <ul className="mt-4 space-y-3 text-[13px] leading-6 text-muted">
                {adminZones.map((z) => (
                  <li key={z.key} className={z.key === category ? 'text-cream' : undefined}>
                    <span className="font-mono text-[10px] text-brand">{z.index}</span> {z.label}
                    <span className="ml-1.5 text-[11px] text-muted">· {z.media === 'video' ? '视频' : z.hasText ? '图文' : '图片'}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-line bg-ink-2/50 p-5 text-xs leading-6 text-muted">
              管理组上传的内容会立即公开。粉丝的二创投稿请引导到「二创投稿」，审核通过后才会展示并发放积分。
            </div>
          </aside>
        </div>
      </main>
    </>
  )
}

export function CreationPage() {
  const deviceId = useDeviceId()
  const [nickname, setNickname] = useState('')
  const [xhsUrl, setXhsUrl] = useState('')
  const [douyinUrl, setDouyinUrl] = useState('')
  const [otherUrl, setOtherUrl] = useState('')
  const [note, setNote] = useState('')
  const [contact, setContact] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<'idle' | 'submitting' | 'done'>('idle')
  const [compressPct, setCompressPct] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [preview])

  const pickFile = (f: File | null) => {
    if (!f) return
    const isImage = f.type.startsWith('image/')
    const isVideo = f.type.startsWith('video/')
    if (!isImage && !isVideo) {
      setErrors((prev) => ({ ...prev, file: '只支持图片或视频文件' }))
      return
    }
    const max = isImage ? 10 * 1024 * 1024 : VIDEO_MAX
    if (f.size > max) {
      setErrors((prev) => ({ ...prev, file: creationPage.errors.fileSize }))
      return
    }
    setErrors((prev) => {
      const next = { ...prev }
      delete next.file
      return next
    })
    if (preview) URL.revokeObjectURL(preview)
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }

  const clearFile = () => {
    if (preview) URL.revokeObjectURL(preview)
    setFile(null)
    setPreview(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!nickname.trim()) errs.nickname = creationPage.errors.nickname
    const xhs = cleanUrl(xhsUrl)
    const douyin = cleanUrl(douyinUrl)
    const other = cleanUrl(otherUrl)
    if (!xhs && !douyin && !other) errs.platform = creationPage.errors.platform
    if (xhs && !isHttpUrl(xhs)) errs.xhs = creationPage.errors.xhs
    if (douyin && !isHttpUrl(douyin)) errs.douyin = creationPage.errors.douyin
    if (other && !isHttpUrl(other)) errs.other = creationPage.errors.other
    setErrors(errs)
    if (Object.keys(errs).length > 0) return
    setStatus('submitting')
    setCompressPct(-1)
    try {
      const uploaded = file
        ? await uploadPhoto(file, { purpose: 'creation', onVideoProgress: setCompressPct })
        : null
      await callApi('creation', {
        nickname: nickname.trim(),
        device_id: deviceId,
        xhs_url: xhs,
        douyin_url: douyin,
        other_url: other,
        note: note.trim(),
        contact: contact.trim(),
        file_path: uploaded?.file_path,
        thumb_path: uploaded?.thumb_path,
        file_size: uploaded?.size ?? file?.size,
      })
      setStatus('done')
      setCompressPct(-1)
    } catch (err) {
      setStatus('idle')
      setCompressPct(-1)
      setErrors({ submit: err instanceof Error ? err.message : creationPage.errors.submit })
    }
  }

  const reset = () => {
    setNickname('')
    setXhsUrl('')
    setCompressPct(-1)
    setDouyinUrl('')
    setOtherUrl('')
    setNote('')
    setContact('')
    clearFile()
    setErrors({})
    setStatus('idle')
    window.scrollTo(0, 0)
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line/70 bg-ink/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 md:px-8">
          <a href="#/" className="flex items-center gap-2.5" aria-label="返回首页">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand font-display text-lg font-bold text-brand-ink">
              狸
            </span>
            <span className="leading-tight">
              <span className="block font-display text-[15px] tracking-wide">{site.name}</span>
              <span className="block font-mono text-[10px] tracking-[0.18em] text-muted">FAN STATION</span>
            </span>
          </a>
          <a href="#/" className="btn-ghost btn-sm">
            {creationPage.backHome}
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20 pt-10 md:px-8 md:pt-14">
        <p className="font-mono text-[10px] tracking-[0.24em] text-brand">{creationPage.tag}</p>
        <h1 className="mt-4 font-display text-3xl leading-snug md:text-4xl">
          {creationPage.titleLead}
          <br className="sm:hidden" />
          {creationPage.titleTail}
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-6 text-muted">{creationPage.desc}</p>
        <p className="mt-2 inline-block rounded-full border border-brand/40 bg-brand/10 px-3 py-1 font-mono text-[10px] text-brand">
          {creationPage.pointsHint}
        </p>

        <ol className="mt-7 grid grid-cols-3 gap-2 rounded-2xl border border-line bg-ink-2/50 p-2 text-center">
          {creationPage.steps.map((step, index) => (
            <li key={step} className="rounded-xl px-2 py-3">
              <span className="font-mono text-[10px] tracking-[0.14em] text-brand">0{index + 1}</span>
              <p className="mt-1 text-xs text-cream">{step}</p>
            </li>
          ))}
        </ol>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          {status === 'done' ? (
            <div className="rise rounded-2xl border border-brand/40 bg-ink-2 p-6 text-center md:p-10">
              <h2 className="font-display text-2xl">{creationPage.doneTitle}</h2>
              <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-muted">
                {creationPage.doneDesc(nickname.trim() || '粉丝')}
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <button type="button" onClick={reset} className="btn-primary">
                  {creationPage.again}
                </button>
                <a href="#/" className="btn-ghost">
                  {creationPage.backHomeButton}
                </a>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="rounded-2xl border border-line bg-ink-2 p-5 md:p-7">
              <div>
                <label htmlFor="cr-nickname" className="field-label">
                  {creationPage.form.nicknameLabel} <span className="text-brand">*</span>
                </label>
                <input
                  id="cr-nickname"
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  maxLength={12}
                  placeholder={creationPage.form.nicknamePlaceholder}
                  className="field-input"
                />
                {errors.nickname ? <p className="mt-1.5 text-xs text-[#e85c75]">{errors.nickname}</p> : null}
              </div>

              <div className="mt-5 rounded-xl border border-line bg-ink px-4 py-3">
                <p className="text-xs leading-5 text-muted">
                  <span className="text-brand">*</span> {creationPage.form.platformHint}
                </p>
                {errors.platform ? <p className="mt-1 text-xs text-[#e85c75]">{errors.platform}</p> : null}
              </div>

              <div className="mt-4">
                <label htmlFor="cr-xhs" className="field-label">
                  {creationPage.form.xhsLabel} <span className="font-normal text-muted">（选填）</span>
                </label>
                <input
                  id="cr-xhs"
                  type="url"
                  inputMode="url"
                  value={xhsUrl}
                  onChange={(e) => setXhsUrl(e.target.value)}
                  placeholder={creationPage.form.xhsPlaceholder}
                  className="field-input font-mono text-sm"
                />
                {errors.xhs ? <p className="mt-1.5 text-xs text-[#e85c75]">{errors.xhs}</p> : null}
              </div>

              <div className="mt-5">
                <label htmlFor="cr-douyin" className="field-label">
                  {creationPage.form.douyinLabel} <span className="font-normal text-muted">（选填）</span>
                </label>
                <input
                  id="cr-douyin"
                  type="url"
                  inputMode="url"
                  value={douyinUrl}
                  onChange={(e) => setDouyinUrl(e.target.value)}
                  placeholder={creationPage.form.douyinPlaceholder}
                  className="field-input font-mono text-sm"
                />
                {errors.douyin ? <p className="mt-1.5 text-xs text-[#e85c75]">{errors.douyin}</p> : null}
              </div>

              <div className="mt-5">
                <label htmlFor="cr-other" className="field-label">
                  {creationPage.form.otherLabel} <span className="font-normal text-muted">（选填）</span>
                </label>
                <input
                  id="cr-other"
                  type="url"
                  inputMode="url"
                  value={otherUrl}
                  onChange={(e) => setOtherUrl(e.target.value)}
                  placeholder={creationPage.form.otherPlaceholder}
                  className="field-input font-mono text-sm"
                />
                {errors.other ? <p className="mt-1.5 text-xs text-[#e85c75]">{errors.other}</p> : null}
              </div>

              <div className="mt-5">
                <span className="field-label">
                  {creationPage.form.fileLabel}{' '}
                  <span className="font-normal text-muted">{creationPage.form.fileOptional}</span>
                </span>
                {file && preview ? (
                  <div className="rounded-xl border border-line bg-ink p-4">
                    <div className="flex items-center gap-4">
                      {file.type.startsWith('video/') ? (
                        <video src={preview} muted playsInline className="h-20 w-20 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <img src={preview} alt="待上传作品预览" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-cream">{file.name}</p>
                        <p className="mt-1 font-mono text-[11px] text-muted">
                          {(file.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>
                      <button type="button" onClick={clearFile} className="btn-ghost btn-sm shrink-0">
                        {creationPage.form.remove}
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex min-h-[130px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-ink px-4 py-6 text-center transition-colors hover:border-[#e8b8bf]">
                    <span className="text-sm text-cream">{creationPage.form.chooseFile}</span>
                    <span className="text-[11px] text-muted">{creationPage.form.fileHint}</span>
                    <input
                      ref={inputRef}
                      type="file"
                      accept="image/*,video/*"
                      className="sr-only"
                      onChange={(e: ChangeEvent<HTMLInputElement>) => pickFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                )}
                {errors.file ? <p className="mt-1.5 text-xs text-[#e85c75]">{errors.file}</p> : null}
              </div>

              <div className="mt-5">
                <label htmlFor="cr-note" className="field-label">
                  {creationPage.form.noteLabel}{' '}
                  <span className="font-normal text-muted">{creationPage.form.noteOptional}</span>
                </label>
                <textarea
                  id="cr-note"
                  rows={3}
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={creationPage.form.notePlaceholder}
                  className="field-input"
                />
                <p className="mt-1.5 text-right font-mono text-[10px] text-muted">{note.length} / 300</p>
              </div>

              <div className="mt-5">
                <label htmlFor="cr-contact" className="field-label">
                  联系方式 <span className="font-normal text-muted">（选填，便于发放奖励）</span>
                </label>
                <input
                  id="cr-contact"
                  value={contact}
                  maxLength={60}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="微信号 / 手机号"
                  className="field-input"
                />
              </div>

              <div className="mt-6 border-t border-line pt-5">
                {errors.submit ? <p className="mb-3 text-center text-xs text-[#e85c75]">{errors.submit}</p> : null}
                {compressPct >= 0 && status === 'submitting' ? (
                  <p className="mb-3 text-center font-mono text-[11px] text-brand">
                    视频压缩中 {compressPct}%（首次需加载压缩引擎，请勿关闭页面）
                  </p>
                ) : null}
                <button type="submit" disabled={status === 'submitting'} className="btn-primary w-full disabled:opacity-60">
                  {status === 'submitting' ? creationPage.form.submitting : creationPage.form.submit}
                </button>
                <p className="mt-3 text-center text-[11px] leading-5 text-muted">{creationPage.form.consent}</p>
              </div>
            </form>
          )}

          <aside className="space-y-4">
            <div className="rounded-2xl border border-line bg-ink-2 p-5">
              <p className="font-mono text-[10px] tracking-[0.2em] text-muted">{creationPage.rules.title}</p>
              <ul className="mt-4 space-y-3 text-[13px] leading-6 text-muted">
                {creationPage.rules.items.map((item, index) => (
                  <li key={item} className="flex gap-2.5">
                    <span className="font-mono text-[10px] text-brand">0{index + 1}</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <FanNotices />
            <div className="rounded-2xl border border-line bg-ink-2/50 p-5 text-xs leading-6 text-muted">
              {creationPage.rules.copyright}
            </div>
          </aside>
        </div>
      </main>
    </>
  )
}

const AI_DAILY_PRESETS = [
  '写一条今晚开播的通知文案，60 字以内',
  '给这组美照想 5 个夸夸标题',
  '写一段感谢粉丝支持的话，真诚但不诱导打赏',
  '规划下周的应援图文选题，给 5 个方向',
  '粉丝问怎么投稿二创，写一段标准回复',
]

const AI_PRESETS = [
  '做一次站点安全检查：列出当前最可能的安全风险、影响和修复步骤',
  '给出一份每周维护清单：备份、权限、内容、成本各要检查什么',
  '分析最近的待办数据，指出异常和需要人工确认的事项',
  '写一份月度维护计划，包含风险和负责人需要做的事',
]

/** 后台 AI 助手：日常辅助 + 站点维护，只有管理组可见 */
export function AdminAiPanel({ token }: { token: string }) {
  const [tab, setTab] = useState<'daily' | 'ops'>('daily')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const isDaily = tab === 'daily'
  const presets = isDaily ? AI_DAILY_PRESETS : AI_PRESETS

  const ask = async (preset?: string) => {
    const content = (preset ?? question).trim()
    if (!content || busy) return
    setQuestion(content)
    setBusy(true)
    setError('')
    setAnswer('')
    try {
      const data = await callApi('ai', {
        mode: isDaily ? 'assist' : 'maintain',
        admin_token: token,
        question: content,
      })
      setAnswer(String(data.result || '（没有返回内容）'))
    } catch (e) {
      setError(e instanceof Error ? e.message : '请求失败，请稍后重试')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mt-6 space-y-4">
      <div className="rounded-2xl border border-line bg-white/70 p-5 md:p-6">
        <div className="flex gap-1 rounded-full border border-line bg-white/60 p-1 text-xs">
          {(
            [
              ['daily', '日常辅助'],
              ['ops', '站点维护'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key)
                setAnswer('')
                setError('')
                setQuestion('')
              }}
              className={`flex-1 rounded-full px-3 py-1.5 transition-colors ${
                tab === key ? 'bg-brand text-white shadow-[0_2px_8px_rgba(230,122,148,0.28)]' : 'text-muted hover:bg-brand/10 hover:text-cream'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <h2 className="mt-4 font-display text-base">{isDaily ? 'AI 日常助理' : 'AI 维护助手'}</h2>
        <p className="mt-1 text-[11px] leading-5 text-muted">
          {isDaily
            ? '写开播通知、夸夸语、应援文案、活动策划和粉丝回复话术，直接给能用的成品。'
            : '问安全体检、备份、权限、数据维护、内容合规等问题；AI 给方案，具体操作仍需你确认。'}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={busy}
              onClick={() => void ask(preset)}
              className="rounded-full border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:text-cream disabled:opacity-50"
            >
              {preset}
            </button>
          ))}
        </div>
        <div className="mt-4">
          <textarea
            rows={3}
            maxLength={1200}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              isDaily
                ? '比如：帮我写一条今晚 20:30 开播的抖音通知，语气活泼一点'
                : '比如：现在后台口令写在前端，怎么改成后端校验？'
            }
            className="field-input"
          />
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-[11px] text-muted">
            {busy ? 'AI 正在处理…' : isDaily ? '生成后可直接复制使用' : '回答仅供参考，执行前请再确认一次'}
          </span>
          <button
            type="button"
            disabled={busy || !question.trim()}
            onClick={() => void ask()}
            className="btn-primary btn-sm disabled:opacity-60"
          >
            {busy ? '生成中…' : '发送'}
          </button>
        </div>
        {error ? <p className="mt-3 text-xs text-[#e85c75]">{error}</p> : null}
      </div>

      {answer ? (
        <div className="rounded-2xl border border-line bg-white/70 p-5 md:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base">{isDaily ? 'AI 回复' : '维护建议'}</h2>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(answer).catch(() => undefined)
              }}
              className="text-[11px] text-muted underline-offset-4 hover:text-cream hover:underline"
            >
              复制
            </button>
          </div>
          <pre className="mt-3 whitespace-pre-wrap font-sans text-[12px] leading-6 text-muted">{answer}</pre>
        </div>
      ) : null}
    </section>
  )
}

type AdminCheckinRow = {
  key: string
  id: string
  legacy: boolean
  shortId: string
  total: number
  streak: number
  firstDay: string
  lastDay: string
  lastTime: string
  checkedToday: boolean
}

/** 站点数据：抖音粉丝、开播场次由管理手动填，首页直接读取 */
export function AdminStatsPanel({ token }: { token: string }) {
  const [week, setWeek] = useState('')
  const [total, setTotal] = useState('')
  const [fans, setFans] = useState('')
  const [nextLive, setNextLive] = useState('20:30')
  const [coverUrl, setCoverUrl] = useState('')
  const [coverBusy, setCoverBusy] = useState(false)
  const [updatedAt, setUpdatedAt] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const load = useCallback(async (keepMessage = false) => {
    setLoading(true)
    try {
      const data = await callApi('admin_stats', { admin_token: token })
      const stats = (data.stats || {}) as Record<string, unknown>
      setWeek(String(stats.weekLive ?? 0))
      setTotal(String(stats.totalLive ?? 0))
      setFans(String(stats.fans ?? 0))
      setNextLive(String(stats.nextLive || '20:30'))
      setCoverUrl(String(stats.coverUrl || ''))
      setUpdatedAt(String(stats.updatedAt || ''))
      if (!keepMessage) setMessage('')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '数据加载失败')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void load()
  }, [load])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      const data = await callApi('admin_stats_save', {
        admin_token: token,
        week_live: Number(week),
        total_live: Number(total),
        fans: Number(fans),
        next_live: nextLive,
        cover_url: coverUrl,
      })
      await load(true)
      const saved = (data.stats || {}) as Record<string, unknown>
      setMessage(
        `已保存：本周 ${saved.weekLive ?? week} 场、累计 ${saved.totalLive ?? total}、粉丝 ${saved.fans ?? fans}，首页已生效`,
      )
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '保存失败，请检查填写')
    } finally {
      setBusy(false)
    }
  }

  const uploadCover = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || coverBusy) return
    setCoverBusy(true)
    setMessage('')
    try {
      const optimized = (await compressImage(file, 1600, 0.86)) || file
      const uploaded = await uploadDirect(optimized, {
        purpose: 'admin',
        adminToken: token,
        category: 'cover',
      })
      if (!uploaded.file_url) throw new Error('上传未返回图片地址')
      setCoverUrl(uploaded.file_url)
      setMessage('封面已上传，点「保存并生效」后首页大图与卡片头像一起换成这张')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '封面上传失败')
    } finally {
      setCoverBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="rounded-2xl border border-line bg-white/70 p-5">
      <h3 className="font-display text-base">站点数据</h3>
      <p className="mt-1 text-[11px] leading-5 text-muted">
        首页顶部这三个数字与开播时间由管理手动维护，抖音没有公开接口可以自动同步。建议每周开播后更新一次。
        {updatedAt ? ` 上次更新：${updatedAt}` : ''}
      </p>
      <div className="mt-4 flex flex-wrap items-start gap-4 rounded-xl border border-line bg-white p-3">
        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-line bg-line/30">
          {coverUrl ? (
            <img src={coverUrl} alt="首页封面" className="h-full w-full object-cover" />
          ) : (
            <span className="grid h-full w-full place-items-center text-[10px] text-muted">未设置</span>
          )}
        </div>
        <div className="min-w-[180px] flex-1">
          <p className="text-[11px] text-muted">首页封面图</p>
          <p className="mt-1 text-[11px] leading-5 text-muted">
            上传后点「保存并生效」。不设置则自动轮播站内照片。
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="btn-primary btn-sm cursor-pointer">
              {coverBusy ? '上传中…' : '上传封面'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => void uploadCover(event)}
                disabled={coverBusy}
              />
            </label>
            {coverUrl ? (
              <button
                type="button"
                onClick={() => setCoverUrl('')}
                className="rounded-full border border-line px-3 py-1 text-[11px] text-muted"
              >
                清除封面
              </button>
            ) : null}
          </div>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] text-muted">下次开播时间（首页倒计时）</span>
          <input
            type="time"
            value={nextLive}
            onChange={(event) => setNextLive(event.target.value)}
            disabled={loading}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 font-mono text-[13px] outline-none focus:border-brand"
          />
        </label>
        <div className="flex items-end pb-1 text-[11px] leading-5 text-muted">
          改成实际开播时间后，首页倒计时和「距离下次开播」会同步刷新。
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="text-[11px] text-muted">本周开播（场）</span>
          <input
            type="number"
            min={0}
            max={100}
            value={week}
            onChange={(event) => setWeek(event.target.value)}
            disabled={loading}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 font-mono text-[13px] outline-none focus:border-brand"
          />
        </label>
        <label className="block">
          <span className="text-[11px] text-muted">累计场次</span>
          <input
            type="number"
            min={0}
            value={total}
            onChange={(event) => setTotal(event.target.value)}
            disabled={loading}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 font-mono text-[13px] outline-none focus:border-brand"
          />
        </label>
        <label className="block">
          <span className="text-[11px] text-muted">抖音粉丝数</span>
          <input
            type="number"
            min={0}
            value={fans}
            onChange={(event) => setFans(event.target.value)}
            disabled={loading}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 font-mono text-[13px] outline-none focus:border-brand"
          />
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || loading} className="btn-primary btn-sm">
          {busy ? '保存中…' : '保存并生效'}
        </button>
        {message ? <span className="text-[11px] text-brand">{message}</span> : null}
      </div>
    </form>
  )
}

export function AdminCheckinPanel({ token }: { token: string }) {
  const [rows, setRows] = useState<AdminCheckinRow[]>([])
  const [loading, setLoading] = useState(true)
  const [keyword, setKeyword] = useState('')
  const [busyId, setBusyId] = useState('')
  const [confirmId, setConfirmId] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await callApi('checkin_admin_list', { admin_token: token })
      setRows(Array.isArray(data.items) ? (data.items as AdminCheckinRow[]) : [])
      setMessage('')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '打卡数据加载失败')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void load()
  }, [load])

  const reset = async (key: string, label: string) => {
    setBusyId(key)
    try {
      await callApi('checkin_admin_reset', { admin_token: token, key })
      setMessage(`已清空 ${label} 的打卡记录，连续和累计从 0 重新开始。`)
      setConfirmId('')
      await load()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '清空失败，请稍后重试')
    } finally {
      setBusyId('')
    }
  }

  const filtered = keyword.trim()
    ? rows.filter((row) => (row.id || row.shortId).toUpperCase().includes(keyword.trim().toUpperCase()))
    : rows
  const todayCount = rows.filter((row) => row.checkedToday).length
  const streakCount = rows.filter((row) => row.streak >= 2).length

  return (
    <section className="mt-6 space-y-4">
      <div className="rounded-2xl border border-line bg-white/70 p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base">打卡名单</h2>
            <p className="mt-1 text-[11px] leading-5 text-muted">
              共 {rows.length} 个 ID · 今日已打卡 {todayCount} 人 · 连续 2 天以上 {streakCount} 人
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜专属 ID"
              className="min-h-9 w-32 rounded-lg border border-line bg-white px-2 font-mono text-xs text-cream outline-none focus:border-brand"
            />
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="rounded-lg border border-line px-3 py-1.5 text-xs text-muted hover:text-cream disabled:opacity-50"
            >
              {loading ? '刷新中…' : '刷新'}
            </button>
          </div>
        </div>

        <p className="mt-3 rounded-xl border border-line bg-white/60 px-3 py-2 text-[11px] leading-5 text-muted">
          每个访客第一次打卡会自动分到一串专属 ID，换设备时输入这串 ID 就能接上。需要清空某个 ID 的记录时，用下面的「清空记录」，ID 本身不变。
        </p>

        {message ? (
          <p className="mt-3 rounded-xl border border-brand/30 bg-brand/10 px-3 py-2 text-[11px] leading-5 text-brand-deep">{message}</p>
        ) : null}

        {filtered.length === 0 ? (
          <p className="mt-4 text-xs text-muted">{loading ? '加载中…' : '还没有人打卡'}</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {filtered.map((row) => (
              <li key={row.id || row.shortId} className="rounded-xl border border-line bg-white/60 px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-mono text-[12px] tracking-wider text-cream">
                      {row.id || `${row.shortId}…`}
                    </span>
                    {row.checkedToday ? (
                      <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[10px] text-brand-deep">今日已打卡</span>
                    ) : (
                      <span className="rounded-full bg-line/60 px-2 py-0.5 text-[10px] text-muted">今日未打卡</span>
                    )}
                    {row.legacy ? <span className="text-[10px] text-muted">旧设备身份</span> : null}
                  </div>
                  {confirmId !== row.key ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmId(row.key)
                        setMessage('')
                      }}
                      className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-muted hover:text-cream"
                    >
                      清空记录
                    </button>
                  ) : null}
                </div>

                <p className="mt-1 text-[11px] leading-5 text-muted">
                  累计 {row.total} 天 · 连续 {row.streak} 天 · 最近 {row.lastTime || '—'}
                  {row.firstDay ? ` · 首卡 ${row.firstDay}` : ''}
                </p>

                {confirmId === row.key ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-brand-deep">清空后这个身份的累计与连续都归零，确定？</span>
                    <button
                      type="button"
                      onClick={() => void reset(row.key, row.id || row.shortId)}
                      disabled={busyId === row.key}
                      className="btn-primary btn-sm disabled:opacity-50"
                    >
                      {busyId === row.key ? '清空中…' : '确认清空'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId('')}
                      className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-muted hover:text-cream"
                    >
                      取消
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

