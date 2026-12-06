import { useCallback, useEffect, useRef, useState } from 'react'
import { callApi, uploadPhoto } from './zones'

const TOKEN_KEY = 'xl-streamer-token'

type Overview = {
  today: number
  ids: number
  pending: number
  notices: number
  trend: { day: string; count: number }[]
  liveStatus: boolean
}

type PendingItem = {
  id: number
  nickname: string
  kind: string
  title: string
  note: string
  file_url: string
  thumb_url: string
  video_url: string
  xhs_url: string
  douyin_url: string
  other_url: string
}

type Tab = 'overview' | 'notice' | 'review'

function readToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export default function StudioPage() {
  const [token, setToken] = useState(readToken)
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loggingIn, setLoggingIn] = useState(false)
  const [tab, setTab] = useState<Tab>('overview')
  const [toast, setToast] = useState('')

  const flash = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2400)
  }, [])

  const login = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!password.trim()) {
      setLoginError('请输入主播口令')
      return
    }
    setLoggingIn(true)
    setLoginError('')
    try {
      await callApi('streamer_login', { password: password.trim() })
      const next = password.trim()
      try {
        sessionStorage.setItem(TOKEN_KEY, next)
      } catch {
        // ignore
      }
      setToken(next)
      setPassword('')
    } catch (e) {
      setLoginError(e instanceof Error ? e.message : '登录失败')
    } finally {
      setLoggingIn(false)
    }
  }

  const logout = () => {
    try {
      sessionStorage.removeItem(TOKEN_KEY)
    } catch {
      // ignore
    }
    setToken('')
  }

  if (!token) {
    return (
      <div className="grain grid min-h-screen place-items-center bg-ink px-5 text-cream">
        <form
          onSubmit={login}
          className="w-full max-w-sm rounded-[26px] border border-line bg-white/75 p-6 shadow-[0_18px_48px_rgba(230,122,148,0.12)]"
        >
          <p className="font-mono text-[10px] tracking-[0.22em] text-brand">STREAMER STUDIO</p>
          <h1 className="art-title mt-2 font-display text-2xl">主播工作台</h1>
          <p className="mt-1.5 text-[12px] leading-6 text-muted">主播专属入口，口令由站长单独设置，与管理后台分开。</p>
          <label className="mt-4 block">
            <span className="text-[11px] text-muted">主播口令</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="请输入主播口令"
              autoComplete="current-password"
              className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[13px] outline-none focus:border-brand"
            />
          </label>
          {loginError ? <p className="mt-2 text-[11px] text-red-500">{loginError}</p> : null}
          <button type="submit" disabled={loggingIn} className="btn-primary mt-4 w-full">
            {loggingIn ? '验证中…' : '进入工作台'}
          </button>
          <a href="#top" className="mt-3 block text-center text-[11px] text-muted hover:text-cream">
            返回首页
          </a>
        </form>
      </div>
    )
  }

  return (
    <div className="grain min-h-screen bg-ink text-cream">
      <div className="mx-auto max-w-2xl px-5 py-8 md:py-12">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-[10px] tracking-[0.2em] text-brand">STREAMER STUDIO</p>
            <h1 className="art-title mt-1 font-display text-xl">主播工作台</h1>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="#top"
              className="rounded-full border border-line px-2.5 py-1 font-mono text-[10px] text-muted hover:border-brand/50 hover:text-cream"
            >
              首页
            </a>
            <button
              type="button"
              onClick={logout}
              className="rounded-full border border-line px-2.5 py-1 font-mono text-[10px] text-muted hover:border-brand/50 hover:text-cream"
            >
              退出
            </button>
          </div>
        </div>

        <div className="mt-5 flex gap-1.5 rounded-full border border-line bg-white/60 p-1">
          {(
            [
              ['overview', '概览'],
              ['notice', '发通知'],
              ['review', '二创审核'],
            ] as [Tab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex-1 rounded-full px-3 py-2 text-[12px] transition-colors ${
                tab === key ? 'bg-brand text-white shadow-[0_2px_8px_rgba(230,122,148,0.28)]' : 'text-muted hover:bg-brand/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'overview' ? <OverviewPanel token={token} flash={flash} /> : null}
        {tab === 'notice' ? <NoticePanel token={token} flash={flash} /> : null}
        {tab === 'review' ? <ReviewPanel token={token} flash={flash} /> : null}

        {toast ? (
          <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-brand-deep px-4 py-2 text-[12px] text-white shadow-lg">
            {toast}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function OverviewPanel({ token, flash }: { token: string; flash: (message: string) => void }) {
  const [data, setData] = useState<Overview | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await callApi('streamer_overview', { streamer_token: token })
      setData({
        today: Number(res.today || 0),
        ids: Number(res.ids || 0),
        pending: Number(res.pending || 0),
        notices: Number(res.notices || 0),
        trend: Array.isArray(res.trend) ? (res.trend as Overview['trend']) : [],
        liveStatus: Boolean(res.liveStatus),
      })
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败')
    }
  }, [token])

  useEffect(() => {
    void load()
  }, [load])

  const toggleLive = async () => {
    if (!data || busy) return
    setBusy(true)
    try {
      const next = !data.liveStatus
      await callApi('streamer_live', { streamer_token: token, live: next })
      setData({ ...data, liveStatus: next })
      flash(next ? '已切换为直播中' : '已切换为未开播')
    } catch (e) {
      flash(e instanceof Error ? e.message : '切换失败')
    } finally {
      setBusy(false)
    }
  }

  const max = Math.max(1, ...(data?.trend.map((item) => item.count) || [1]))

  return (
    <div className="mt-4 space-y-3">
      <section className="rounded-2xl border border-line bg-white/70 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base">开播状态</h2>
            <p className="mt-0.5 text-[11px] text-muted">
              {data?.liveStatus ? '首页正在显示「直播中」' : '首页显示「暂未开播」'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleLive}
            disabled={busy || !data}
            aria-pressed={data?.liveStatus || false}
            className={`relative h-8 w-14 shrink-0 rounded-full border transition-colors ${
              data?.liveStatus ? 'border-brand bg-brand' : 'border-line bg-ink-3'
            }`}
          >
            <span
              className={`absolute top-1 size-6 rounded-full bg-white shadow transition-all ${
                data?.liveStatus ? 'left-7' : 'left-1'
              }`}
            />
          </button>
        </div>
      </section>

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-500">{error}</p>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5">
        {[
          { label: '今日打卡', value: data ? `${data.today} 人` : '—' },
          { label: '专属 ID 总数', value: data ? `${data.ids} 个` : '—' },
          { label: '待审二创', value: data ? `${data.pending} 件` : '—' },
          { label: '已发通知', value: data ? `${data.notices} 条` : '—' },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-line bg-white/70 px-4 py-3.5">
            <p className="font-mono text-lg text-brand-deep">{item.value}</p>
            <p className="mt-0.5 text-[11px] text-muted">{item.label}</p>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-line bg-white/70 p-5">
        <h2 className="font-display text-base">近 7 天打卡</h2>
        {data && data.trend.length > 0 ? (
          <div className="mt-4 flex h-32 items-end gap-2">
            {data.trend.map((item) => (
              <div key={item.day} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="font-mono text-[10px] text-muted">{item.count}</span>
                <div
                  className="w-full rounded-t-md bg-brand/60"
                  style={{ height: `${Math.max(6, (item.count / max) * 84)}px` }}
                />
                <span className="font-mono text-[9px] text-muted">{item.day}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-[12px] text-muted">还没有打卡数据。</p>
        )}
        <button type="button" onClick={() => void load()} className="mt-3 text-[11px] text-brand hover:underline">
          刷新数据
        </button>
      </section>
    </div>
  )
}

function NoticePanel({ token, flash }: { token: string; flash: (message: string) => void }) {
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0] || null
    setFile(next)
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return next ? URL.createObjectURL(next) : ''
    })
  }

  const clear = () => {
    setFile(null)
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return ''
    })
    if (inputRef.current) inputRef.current.value = ''
  }

  const publish = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!title.trim() && !note.trim() && !file) {
      flash('写一句话或选一张图再发布')
      return
    }
    setBusy(true)
    try {
      let filePath = ''
      let thumbPath = ''
      if (file) {
        const up = await uploadPhoto(file, { purpose: 'admin', category: 'notice', streamerToken: token })
        filePath = up.file_path
        thumbPath = up.thumb_path || up.file_path
      }
      await callApi('streamer_notice', {
        streamer_token: token,
        title: title.trim(),
        note: note.trim(),
        file_path: filePath,
        thumb_path: thumbPath,
      })
      setTitle('')
      setNote('')
      clear()
      flash('通知已发布，首页立即生效')
    } catch (e) {
      flash(e instanceof Error ? e.message : '发布失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={publish} className="mt-4 space-y-3 rounded-2xl border border-line bg-white/70 p-5">
      <div>
        <h2 className="font-display text-base">一句话发通知</h2>
        <p className="mt-0.5 text-[11px] text-muted">发布后立刻出现在首页通知区，也可以配一张图。</p>
      </div>
      <label className="block">
        <span className="text-[11px] text-muted">标题（选填）</span>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={80}
          placeholder="例如：今晚 21:00 加播一场"
          className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[13px] outline-none focus:border-brand"
        />
      </label>
      <label className="block">
        <span className="text-[11px] text-muted">正文</span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={4}
          maxLength={2000}
          placeholder="想说的一句话写在这里"
          className="mt-1 w-full resize-none rounded-xl border border-line bg-white px-3 py-2.5 text-[13px] outline-none focus:border-brand"
        />
      </label>

      <div>
        <span className="text-[11px] text-muted">配图（选填）</span>
        <div className="mt-1 flex items-center gap-3">
          <button type="button" onClick={() => inputRef.current?.click()} className="btn-ghost btn-sm">
            选择图片
          </button>
          {preview ? (
            <>
              <img src={preview} alt="待发布图片" className="size-14 rounded-lg border border-line object-cover" />
              <button type="button" onClick={clear} className="text-[11px] text-muted hover:text-red-500">
                移除
              </button>
            </>
          ) : null}
          <input ref={inputRef} type="file" accept="image/*" onChange={pick} className="hidden" />
        </div>
      </div>

      <button type="submit" disabled={busy} className="btn-primary w-full">
        {busy ? '发布中…' : '发布通知'}
      </button>
    </form>
  )
}

function ReviewPanel({ token, flash }: { token: string; flash: (message: string) => void }) {
  const [items, setItems] = useState<PendingItem[]>([])
  const [loading, setLoading] = useState(true)
  const [reason, setReason] = useState('')
  const [busyId, setBusyId] = useState(0)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await callApi('streamer_pending', { streamer_token: token })
      setItems(Array.isArray(res.items) ? (res.items as PendingItem[]) : [])
    } catch (e) {
      flash(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [token, flash])

  useEffect(() => {
    void load()
  }, [load])

  const review = async (item: PendingItem, decision: 'approve' | 'reject') => {
    if (busyId) return
    setBusyId(item.id)
    try {
      await callApi('streamer_review', {
        streamer_token: token,
        id: item.id,
        decision,
        reason: decision === 'reject' ? reason.trim() : '',
      })
      setItems((prev) => prev.filter((entry) => entry.id !== item.id))
      flash(decision === 'approve' ? '已通过，作品已上首页' : '已驳回')
    } catch (e) {
      flash(e instanceof Error ? e.message : '操作失败')
    } finally {
      setBusyId(0)
    }
  }

  return (
    <div className="mt-4 space-y-3">
      <div className="rounded-2xl border border-line bg-white/70 p-4">
        <p className="text-[11px] text-muted">驳回原因（选填，会通知投稿人）</p>
        <input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={200}
          placeholder="例如：图片不够清晰"
          className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-[12px] outline-none focus:border-brand"
        />
      </div>

      {loading ? <p className="text-[12px] text-muted">加载中…</p> : null}
      {!loading && items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-white/70 p-6 text-center">
          <p className="text-[13px]">暂时没有待审作品</p>
          <button type="button" onClick={() => void load()} className="mt-2 text-[11px] text-brand hover:underline">
            刷新
          </button>
        </div>
      ) : null}

      {items.map((item) => {
        const isVideo = item.kind === 'video'
        const image = item.thumb_url || item.file_url
        return (
          <section key={item.id} className="overflow-hidden rounded-2xl border border-line bg-white/70">
            {isVideo ? (
              item.video_url ? (
                <video src={item.video_url} controls className="aspect-video w-full bg-black object-contain" />
              ) : null
            ) : image ? (
              <img src={image} alt={item.title || '投稿作品'} className="max-h-[320px] w-full object-cover" />
            ) : null}
            <div className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-medium">{item.title || item.nickname || '未命名投稿'}</p>
                <span className="font-mono text-[10px] text-muted">#{item.id}</span>
              </div>
              {item.note ? <p className="mt-1 text-[12px] leading-6 text-muted">{item.note}</p> : null}
              <div className="mt-2 flex flex-wrap gap-2">
                {item.xhs_url ? (
                  <a href={item.xhs_url} target="_blank" rel="noreferrer" className="text-[11px] text-brand hover:underline">
                    小红书
                  </a>
                ) : null}
                {item.douyin_url ? (
                  <a href={item.douyin_url} target="_blank" rel="noreferrer" className="text-[11px] text-brand hover:underline">
                    抖音
                  </a>
                ) : null}
                {item.other_url ? (
                  <a href={item.other_url} target="_blank" rel="noreferrer" className="text-[11px] text-brand hover:underline">
                    其他链接
                  </a>
                ) : null}
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void review(item, 'approve')}
                  disabled={busyId === item.id}
                  className="btn-primary btn-sm flex-1"
                >
                  通过
                </button>
                <button
                  type="button"
                  onClick={() => void review(item, 'reject')}
                  disabled={busyId === item.id}
                  className="btn-ghost btn-sm flex-1"
                >
                  驳回
                </button>
              </div>
            </div>
          </section>
        )
      })}
    </div>
  )
}
