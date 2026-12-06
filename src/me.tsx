import { useEffect, useState } from 'react'
import { callApi, readCheckinId } from './zones'

type MeProfile = {
  id: string
  name: string
  total: number
  streak: number
  firstDay: string
  lastDay: string
  checkedToday: boolean
}

const EMPTY: MeProfile = {
  id: '',
  name: '',
  total: 0,
  streak: 0,
  firstDay: '',
  lastDay: '',
  checkedToday: false,
}

export default function MePage() {
  const [profile, setProfile] = useState<MeProfile>(EMPTY)
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const data = await callApi('me_profile', { id: readCheckinId() })
        if (!alive) return
        const next: MeProfile = {
          id: String(data.id || ''),
          name: String(data.name || ''),
          total: Number(data.total || 0),
          streak: Number(data.streak || 0),
          firstDay: String(data.firstDay || ''),
          lastDay: String(data.lastDay || ''),
          checkedToday: Boolean(data.checkedToday),
        }
        setProfile(next)
        setDraft(next.name)
      } catch {
        if (alive) setMessage('个人信息加载失败，请刷新重试')
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  const saveName = async () => {
    const name = draft.trim()
    if (!name) {
      setMessage('先写一个名字再保存')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      const data = await callApi('me_rename', { id: profile.id, name })
      setProfile((prev) => ({ ...prev, name: String(data.name || name) }))
      setMessage('名字已保存')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '保存失败，请稍后重试')
    } finally {
      setSaving(false)
    }
  }

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(profile.id)
      setMessage('专属 ID 已复制')
    } catch {
      setMessage('复制失败，长按上面的 ID 手动复制即可')
    }
  }

  return (
    <div id="top" className="grain min-h-screen bg-ink text-cream">
      <div className="mx-auto max-w-2xl px-5 py-10 md:px-8 md:py-14">
        <a
          href="#top"
          className="font-mono text-[10px] tracking-[0.18em] text-muted transition-colors hover:text-cream"
        >
          ← 返回首页
        </a>

        <h1 className="mt-4 font-display text-2xl">我的</h1>
        <p className="mt-2 text-[12px] leading-6 text-muted">
          这里放你的基本信息：专属 ID 和名字。ID 是打卡身份的凭证，换设备时在打卡区输入它就能接上。
        </p>

        {message ? (
          <p className="mt-4 rounded-xl border border-brand/30 bg-brand/10 px-3 py-2 text-[12px] text-brand-deep">
            {message}
          </p>
        ) : null}

        <section className="mt-5 rounded-2xl border border-line bg-white/70 p-5">
          <h2 className="font-display text-base">基本信息</h2>

          <div className="mt-4 space-y-4">
            <div>
              <p className="text-[11px] text-muted">专属 ID</p>
              {profile.id ? (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[15px] tracking-widest text-brand-deep">{profile.id}</span>
                  <button
                    type="button"
                    onClick={() => void copyId()}
                    className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-muted transition-colors hover:text-cream"
                  >
                    复制
                  </button>
                </div>
              ) : (
                <p className="mt-1 text-[12px] text-muted">
                  {loading ? '读取中…' : '还没有专属 ID，先去首页打卡区打卡，系统会自动分配一个。'}
                </p>
              )}
            </div>

            <div>
              <p className="text-[11px] text-muted">名字</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={20}
                  disabled={!profile.id}
                  placeholder={profile.id ? '给自己起个名字' : '打卡后就能设置'}
                  aria-label="名字"
                  className="min-h-10 flex-1 rounded-xl border border-line bg-white px-3 text-[13px] text-cream outline-none transition-colors placeholder:text-muted/70 focus:border-brand disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => void saveName()}
                  disabled={!profile.id || saving}
                  className="btn-primary btn-sm disabled:opacity-50"
                >
                  {saving ? '保存中…' : '保存'}
                </button>
              </div>
              <p className="mt-1 text-[11px] leading-5 text-muted">
                名字跟着专属 ID 走，换设备输入 ID 后还能看到；留空不影响打卡。
              </p>
            </div>
          </div>
        </section>

        <section className="mt-4 rounded-2xl border border-line bg-white/70 p-5">
          <h2 className="font-display text-base">打卡记录</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl border border-line bg-white/60 px-3 py-3">
              <p className="font-mono text-lg text-brand-deep">{profile.streak}</p>
              <p className="mt-0.5 text-[11px] text-muted">连续天数</p>
            </div>
            <div className="rounded-xl border border-line bg-white/60 px-3 py-3">
              <p className="font-mono text-lg text-brand-deep">{profile.total}</p>
              <p className="mt-0.5 text-[11px] text-muted">累计天数</p>
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-5 text-muted">
            今日{profile.checkedToday ? '已打卡' : '还没打卡'}
            {profile.firstDay ? ` · 首卡 ${profile.firstDay}` : ''}
            {profile.lastDay ? ` · 最近 ${profile.lastDay}` : ''}
          </p>
        </section>

        <button
          type="button"
          onClick={() => {
            window.location.hash = ''
            window.setTimeout(() => {
              document.getElementById('zones')?.scrollIntoView({ behavior: 'smooth' })
            }, 60)
          }}
          className="btn-primary btn-sm mt-5 inline-flex"
        >
          去打卡区
        </button>
      </div>
    </div>
  )
}
