import { useEffect, useRef, useState, type FormEvent } from 'react'
import { PREVIEW_KEY, admin, contentGroups, photoList } from './content'
import { deleteStoredPhoto, listStoredPhotos, putStoredPhoto } from './lib/photoStore'
import { AdminAiPanel, AdminCheckinPanel, AdminReviewPanel, AdminStatsPanel, API_URL } from './zones'

type Dict = Record<string, unknown>
type Tab = 'content' | 'photos' | 'review' | 'checkin' | 'stats' | 'ai' | 'publish'
type StoredPhoto = { blob: Blob; url: string }

const DRAFT_KEY = 'xl-admin-draft'
const TOKEN_KEY = 'xl-admin-token'
const MAX_PHOTO_SIZE = 10 * 1024 * 1024

const asDict = (value: unknown): Dict =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Dict) : {}

const asText = (value: unknown) => (typeof value === 'string' ? value : value == null ? '' : String(value))

// 老草稿缺少后来新增的分组/字段时，用默认值补齐，避免编辑时把新字段写成空
function fillMissing(target: Dict, defaults: Dict) {
  for (const [key, value] of Object.entries(defaults)) {
    if (target[key] === undefined) {
      target[key] = value
      continue
    }
    const targetValue = target[key]
    const targetIsDict = targetValue && typeof targetValue === 'object' && !Array.isArray(targetValue)
    const defaultIsDict = value && typeof value === 'object' && !Array.isArray(value)
    if (targetIsDict && defaultIsDict) {
      fillMissing(targetValue as Dict, value as Dict)
    }
  }
}

const cloneDefaults = (): Dict => {
  const base = JSON.parse(JSON.stringify(contentGroups)) as Dict
  base.photos = [...photoList]
  return base
}

function loadDraft(): Dict {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const draft = parsed as Dict
        // 老草稿补上后来新增的分组与字段
        fillMissing(draft, cloneDefaults())
        return draft
      }
    }
  } catch {
    // 草稿损坏时回退到当前线上内容
  }
  return cloneDefaults()
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

function exportStamp() {
  return new Date().toISOString().slice(0, 10).replace(/-/g, '')
}

const photoName = (path: string) => path.split('/').pop() || path

const PROBE_SLOTS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']
const PROBE_EXTS = ['jpg', 'jpeg', 'png', 'webp']

// 探测站点里已有的 public/photos 照片，避免第一次上传时把旧照片挤掉
// 两阶段探测：先并行试所有槽位的 .jpg，未命中的再串行补试其他扩展名
function probeDeployedPhotos(): Promise<string[]> {
  const tryOne = (name: string, ext: string) =>
    new Promise<string | null>((resolve) => {
      const img = new Image()
      img.onload = () => resolve(`/photos/${name}.${ext}`)
      img.onerror = () => resolve(null)
      img.src = `/photos/${name}.${ext}`
    })

  return (async () => {
    const jpgResults = await Promise.all(PROBE_SLOTS.map((name) => tryOne(name, 'jpg')))
    const list: string[] = []
    const missing: string[] = []
    PROBE_SLOTS.forEach((name, i) => {
      const hit = jpgResults[i]
      if (hit) list.push(hit)
      else missing.push(name)
    })
    for (const name of missing) {
      for (const ext of PROBE_EXTS.slice(1)) {
        const hit = await tryOne(name, ext)
        if (hit) {
          list.push(hit)
          break
        }
      }
    }
    return list
  })()
}

type Field = {
  key: string
  label: string
  multiline?: boolean
  number?: boolean
  choices?: { value: string; label: string }[]
}
type FormGroup = { key: string; label: string; hint: string; fields: Field[] }

const FORM_GROUPS: FormGroup[] = [
  {
    key: 'site',
    label: '站点基本信息',
    hint: '名字和频道名会出现在首屏与页头；开播时间、粉丝数请到「站点数据」里改',
    fields: [
      { key: 'name', label: '主播名' },
      { key: 'channel', label: '频道名' },
    ],
  },
  {
    key: 'hero',
    label: '首屏大字',
    hint: '首页最上方的标题、说明和两个按钮',
    fields: [
      { key: 'tag', label: '左上角标签' },
      { key: 'role', label: '身份说明' },
      { key: 'nameSuffix', label: '名字后缀（可放 emoji）' },
      { key: 'titleLead', label: '主标题 · 前半句' },
      { key: 'titleAccent', label: '主标题 · 粉色强调词' },
      { key: 'titleTail', label: '主标题 · 后半句' },
      { key: 'desc', label: '介绍文字', multiline: true },
      { key: 'primaryCta', label: '主按钮文字' },
      { key: 'secondaryCta', label: '次按钮文字' },
    ],
  },
  {
    key: 'appearance',
    label: '外观与字体',
    hint: '首页大标题和分区标题使用的字体，选完可点「预览改动」查看',
    fields: [
      {
        key: 'titleFont',
        label: '标题字体',
        choices: [
          { value: 'default', label: '默认宋体' },
          { value: 'kuaile', label: '站酷快乐体（圆润活泼）' },
          { value: 'xiaowei', label: '站酷小薇体（可爱手写）' },
          { value: 'brush', label: '马善政毛笔体（书法）' },
        ],
      },
    ],
  },
  {
    key: 'photoArchive',
    label: '照片存档板块',
    hint: '存档墙的标题和年份',
    fields: [
      { key: 'title', label: '标题' },
      { key: 'subtitle', label: '英文小标' },
      { key: 'year', label: '年份' },
      { key: 'totalPrefix', label: '数量前缀' },
      { key: 'totalSuffix', label: '数量后缀' },
      { key: 'pendingLabel', label: '空位提示' },
    ],
  },
]

export default function AdminPage() {
  // 口令只保存在本机会话里，页面源码中不含明文
  const [adminToken, setAdminToken] = useState(() => {
    try {
      return sessionStorage.getItem(TOKEN_KEY) || ''
    } catch {
      return ''
    }
  })
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [logging, setLogging] = useState(false)
  const [config, setConfig] = useState<Dict>(loadDraft)
  const [tab, setTab] = useState<Tab>('content')
  const [formPage, setFormPage] = useState(0)
  const [notice, setNotice] = useState('')
  const [savedAt, setSavedAt] = useState('')
  const [advancedGroup, setAdvancedGroup] = useState('site')
  const [jsonText, setJsonText] = useState('')
  const [jsonError, setJsonError] = useState('')
  const [stored, setStored] = useState<Record<string, StoredPhoto>>({})
  const [photoError, setPhotoError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportMessage, setExportMessage] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [publishMessage, setPublishMessage] = useState('')
  const photoInputRef = useRef<HTMLInputElement>(null)
  const importInputRef = useRef<HTMLInputElement>(null)
  const seededRef = useRef(false)

  const paths = Array.isArray(config.photos)
    ? (config.photos as unknown[]).filter((item): item is string => typeof item === 'string')
    : []

  const currentPassword = adminToken

  // 草稿自动保存在本机，刷新后台不会丢
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(config))
        setSavedAt(new Date().toLocaleTimeString('zh-CN', { hour12: false }))
      } catch {
        // 存储满了就忽略，导出 zip 不受影响
      }
    }, 300)
    return () => window.clearTimeout(timer)
  }, [config])

  // 第一次进入时把站点已有照片载入列表
  useEffect(() => {
    if (!adminToken || seededRef.current) return
    seededRef.current = true
    void probeDeployedPhotos().then((found) => {
      if (found.length === 0) return
      setConfig((prev) => {
        const current = Array.isArray(prev.photos) ? (prev.photos as unknown[]) : []
        return current.length > 0 ? prev : { ...prev, photos: found }
      })
    })
  }, [adminToken])

  // 读取本机上传的照片，同时生成预览地址
  useEffect(() => {
    if (!adminToken) return
    void listStoredPhotos().then((entries) => {
      const map: Record<string, StoredPhoto> = {}
      entries.forEach((entry) => {
        map[entry.name] = { blob: entry.blob, url: URL.createObjectURL(entry.blob) }
      })
      setStored(map)
    })
  }, [adminToken])

  const switchTab = (key: Tab) => {
    setTab(key)
    if (key === 'publish') {
      setJsonText(JSON.stringify(config[advancedGroup] ?? null, null, 2))
      setJsonError('')
    }
  }

  const chooseAdvancedGroup = (key: string) => {
    setAdvancedGroup(key)
    setJsonText(JSON.stringify(config[key] ?? null, null, 2))
    setJsonError('')
  }

  const login = async (event: FormEvent) => {
    event.preventDefault()
    if (!password.trim()) {
      setLoginError('请输入管理口令')
      return
    }
    setLogging(true)
    setLoginError('')
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'admin_login', password: password.trim() }),
      })
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null
      if (!res.ok || !data?.ok) throw new Error(data?.error || '口令不正确')
      try {
        sessionStorage.setItem(TOKEN_KEY, password.trim())
      } catch {
        // ignore
      }
      setAdminToken(password.trim())
      setPassword('')
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : '登录失败，请稍后再试')
    } finally {
      setLogging(false)
    }
  }

  const setField = (group: string, field: string, value: unknown) => {
    setConfig((prev) => ({ ...prev, [group]: { ...asDict(prev[group]), [field]: value } }))
  }

  const saveAdvanced = () => {
    try {
      const parsed: unknown = JSON.parse(jsonText)
      if (!parsed || typeof parsed !== 'object') throw new Error('不是一个对象或数组')
      setConfig((prev) => ({ ...prev, [advancedGroup]: parsed }))
      setJsonText(JSON.stringify(parsed, null, 2))
      setJsonError('')
      setNotice(`已保存「${advancedGroup}」，记得导出或预览确认`)
    } catch (error) {
      setJsonError(error instanceof Error ? error.message : 'JSON 格式有误')
    }
  }

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const accepted: { name: string; blob: Blob }[] = []
    const errors: string[] = []
    Array.from(files).forEach((file, index) => {
      if (!file.type.startsWith('image/')) {
        errors.push(`${file.name} 不是图片`)
        return
      }
      if (file.size > MAX_PHOTO_SIZE) {
        errors.push(`${file.name} 超过 10MB`)
        return
      }
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
      accepted.push({ name: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}.${ext}`, blob: file })
    })
    setPhotoError(errors.join('；'))
    if (accepted.length === 0) return
    await Promise.all(accepted.map((item) => putStoredPhoto(item.name, item.blob)))
    setStored((prev) => {
      const next = { ...prev }
      accepted.forEach((item) => {
        next[item.name] = { blob: item.blob, url: URL.createObjectURL(item.blob) }
      })
      return next
    })
    setConfig((prev) => {
      const list = Array.isArray(prev.photos) ? [...(prev.photos as string[])] : []
      accepted.forEach((item) => list.push(`/photos/${item.name}`))
      return { ...prev, photos: list }
    })
    setNotice(`已添加 ${accepted.length} 张照片，导出 zip 后会一起上传`)
  }

  const movePhoto = (index: number, direction: -1 | 1) => {
    setConfig((prev) => {
      const list = Array.isArray(prev.photos) ? [...(prev.photos as string[])] : []
      const target = index + direction
      if (target < 0 || target >= list.length) return prev
      ;[list[index], list[target]] = [list[target], list[index]]
      return { ...prev, photos: list }
    })
  }

  const removePhoto = async (index: number) => {
    const path = paths[index]
    const name = photoName(path)
    if (stored[name]) {
      URL.revokeObjectURL(stored[name].url)
      await deleteStoredPhoto(name)
      setStored((prev) => {
        const next = { ...prev }
        delete next[name]
        return next
      })
    }
    setConfig((prev) => ({
      ...prev,
      photos: (Array.isArray(prev.photos) ? (prev.photos as string[]) : []).filter((item) => item !== path),
    }))
  }

  const preview = () => {
    try {
      localStorage.setItem(PREVIEW_KEY, JSON.stringify(config))
      window.open(`${window.location.origin}${window.location.pathname}#/`, '_blank', 'noopener')
      setNotice('已打开本机预览。预览只影响这个浏览器，线上访客看到的是旧版')
    } catch {
      setNotice('预览写入失败，可能是浏览器存储已满')
    }
  }

  const clearPreview = () => {
    localStorage.removeItem(PREVIEW_KEY)
    setNotice('已清除本机预览，刷新首页就会恢复线上内容')
  }

  const resetDraft = () => {
    if (!window.confirm('会丢弃本机草稿并重新读取线上内容，确定吗？')) return
    localStorage.removeItem(DRAFT_KEY)
    localStorage.removeItem(PREVIEW_KEY)
    window.location.reload()
  }

  const publishLive = async () => {
    setPublishing(true)
    setPublishMessage('')
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'publish_content', admin_token: currentPassword, content: config }),
      })
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; updated_at?: string } | null
      if (!res.ok || !data?.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      const time = data.updated_at ? new Date(data.updated_at).toLocaleTimeString('zh-CN', { hour12: false }) : ''
      // 发布后用线上版本覆盖本机预览，避免旧预览继续挡住新内容
      try {
        localStorage.removeItem(PREVIEW_KEY)
      } catch {
        // ignore
      }
      setPublishMessage(`已发布上线${time ? `（${time}）` : ''}，全站访客刷新即可看到新内容。`)
      setNotice('已发布上线，可以打开首页确认效果')
    } catch (error) {
      setPublishMessage(`发布失败：${error instanceof Error ? error.message : '网络错误，请稍后再试'}`)
    } finally {
      setPublishing(false)
    }
  }

  const downloadContentJson = () => {
    downloadBlob(new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' }), 'content.json')
    setNotice('已导出 content.json。想整体更新站点，请用「导出整站 zip」')
  }

  const importContentJson = async (file: File | null) => {
    if (!file) return
    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('文件内容不是配置对象')
      setConfig(parsed as Dict)
      if (tab === 'publish') {
        setJsonText(JSON.stringify((parsed as Dict)[advancedGroup] ?? null, null, 2))
      }
      setNotice('已导入 content.json，检查无误后再导出整站 zip')
    } catch (error) {
      setNotice(`导入失败：${error instanceof Error ? error.message : '文件不是合法 JSON'}`)
    }
  }

  const exportZip = async () => {
    setExporting(true)
    setExportMessage('正在读取站点文件清单…')
    try {
      const base = import.meta.env.BASE_URL
      const manifestResponse = await fetch(`${base}asset-manifest.json`, { cache: 'no-store' })
      if (!manifestResponse.ok) {
        throw new Error('读不到 asset-manifest.json。开发模式下无法打包，请先在构建后的站点里操作，或只导出 content.json')
      }
      const manifest = (await manifestResponse.json()) as unknown
      if (!Array.isArray(manifest)) throw new Error('文件清单格式不正确')
      const files = manifest.filter((file): file is string => typeof file === 'string')

      const { default: JSZip } = await import('jszip')
      const zip = new JSZip()

      for (let index = 0; index < files.length; index += 1) {
        const file = files[index]
        if (file === 'content.json') continue
        setExportMessage(`正在打包 ${index + 1} / ${files.length}：${file}`)
        const response = await fetch(`${base}${file}`, { cache: 'no-store' })
        if (!response.ok) throw new Error(`读取 ${file} 失败`)
        zip.file(file, await response.blob())
      }

      setExportMessage('正在写入最新文案与照片…')
      // 清单也放进包里，否则下次在线上后台导出时会找不到文件列表
      zip.file('asset-manifest.json', JSON.stringify(files, null, 2))
      zip.file('content.json', JSON.stringify(config, null, 2))
      for (const path of paths) {
        const item = stored[photoName(path)]
        if (item) zip.file(`photos/${photoName(path)}`, item.blob)
      }

      setExportMessage('正在压缩 zip…')
      const archive = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      })
      const stamp = exportStamp()
      downloadBlob(archive, `小狸应援站-更新-${stamp}.zip`)
      setExportMessage('打包完成。把 zip 上传到 Cloudflare Pages 覆盖旧版本即可生效')
      setNotice('导出成功：Cloudflare Pages → 创建新部署 → 直接上传这个 zip')
    } catch (error) {
      setExportMessage(error instanceof Error ? error.message : '打包失败，请重试')
    } finally {
      setExporting(false)
    }
  }

  if (!adminToken) {
    return (
      <div className="grain grid min-h-screen place-items-center bg-ink px-5 text-cream">
        <form onSubmit={login} className="w-full max-w-sm rounded-2xl border border-line bg-white/70 p-7 shadow-sm">
          <p className="font-mono text-[10px] tracking-[0.28em] text-brand-deep">{admin.subtitle}</p>
          <h1 className="mt-2 font-display text-2xl">{admin.title}</h1>
          <p className="mt-2 text-xs leading-5 text-muted">请输入管理口令后进入后台。</p>
          <label className="field-label mt-6" htmlFor="admin-password">
            管理口令
          </label>
          <input
            id="admin-password"
            type="password"
            className="field-input"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="请输入口令"
            autoComplete="current-password"
            autoFocus
          />
          {loginError ? <p className="mt-2 text-xs text-brand-deep">{loginError}</p> : null}
          <button type="submit" className="btn-primary mt-4 w-full" disabled={logging}>
            {logging ? '验证中…' : '进入后台'}
          </button>
          <a href="#/" className="mt-3 inline-block text-xs text-muted underline-offset-4 hover:text-cream hover:underline">
            ← 返回首页
          </a>
        </form>
      </div>
    )
  }

  return (
    <div className="grain min-h-screen bg-ink text-cream">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-ink/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-3 md:px-8">
          <div>
            <p className="font-mono text-[9px] tracking-[0.28em] text-brand-deep">{admin.subtitle}</p>
            <h1 className="font-display text-lg">{admin.title}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a href="#/" className="btn-ghost btn-sm">
              查看首页
            </a>
            <button type="button" className="btn-ghost btn-sm" onClick={preview}>
              预览改动
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={clearPreview}>
              清除预览
            </button>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => {
                try {
                  sessionStorage.removeItem(TOKEN_KEY)
                } catch {
                  // ignore
                }
                setAdminToken('')
              }}
            >
              退出
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 pb-20 pt-6 md:px-8">
        <div className="flex gap-1 overflow-x-auto rounded-full border border-line bg-white/60 p-1 text-sm">
          {(
            [
              ['content', '常用文案'],
              ['photos', '照片'],
              ['review', '二创审核'],
              ['checkin', '打卡名单'],
              ['stats', '站点数据'],
              ['upload', '内容上传'],
              ['ai', 'AI 维护'],
              ['publish', '更新发布'],
            ] as [string, string][]
          ).map(([key, label]) =>
            key === 'upload' ? (
              <a
                key={key}
                href="#/upload"
                className="whitespace-nowrap rounded-full px-4 py-2 text-muted transition-colors hover:text-cream"
              >
                {label}
              </a>
            ) : (
              <button
                key={key}
                type="button"
                onClick={() => switchTab(key as Tab)}
                className={`whitespace-nowrap rounded-full px-4 py-2 transition-colors ${
                  tab === key ? 'bg-brand text-white shadow-[0_2px_8px_rgba(230,122,148,0.28)]' : 'text-muted hover:bg-brand/10 hover:text-cream'
                }`}
              >
                {label}
              </button>
            ),
          )}
        </div>

        {notice ? (
          <p className="mt-4 rounded-xl border border-brand/30 bg-brand/10 px-4 py-3 text-xs leading-5 text-brand-deep">
            {notice}
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-white/60 px-4 py-3 text-[11px] leading-5 text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
            改动只存在本机{savedAt ? `（${savedAt} 已保存）` : ''}，尚未上线，访客看不到新内容。
          </span>
          {tab !== 'publish' ? (
            <button type="button" className="link-arrow text-[11px]" onClick={() => switchTab('publish')}>
              去「更新发布」<span aria-hidden="true">→</span>
            </button>
          ) : null}
        </div>

        {tab === 'content' ? (
          <div className="mt-6">
            <div className="flex gap-1 overflow-x-auto rounded-full border border-line bg-white/60 p-1 text-xs">
              {FORM_GROUPS.map((group, index) => (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => setFormPage(index)}
                  className={`whitespace-nowrap rounded-full px-3 py-1.5 transition-colors ${
                    index === formPage ? 'bg-brand text-white shadow-[0_2px_8px_rgba(230,122,148,0.28)]' : 'text-muted hover:bg-brand/10 hover:text-cream'
                  }`}
                >
                  {index + 1}. {group.label.replace('板块', '')}
                </button>
              ))}
            </div>

            {(() => {
              const group = FORM_GROUPS[formPage]
              const values = asDict(config[group.key])
              return (
                <section key={group.key} className="mt-4 rounded-2xl border border-line bg-white/70 p-5 md:p-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-display text-base">{group.label}</h2>
                    <p className="text-[11px] text-muted">{group.hint}</p>
                  </div>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {group.fields.map((field) => (
                      <label
                        key={field.key}
                        className={field.multiline ? 'sm:col-span-2' : undefined}
                        htmlFor={`${group.key}-${field.key}`}
                      >
                        <span className="field-label">{field.label}</span>
                        {field.choices ? (
                          <select
                            id={`${group.key}-${field.key}`}
                            className="field-input"
                            value={asText(values[field.key])}
                            onChange={(event) => setField(group.key, field.key, event.target.value)}
                          >
                            {field.choices.map((choice) => (
                              <option key={choice.value} value={choice.value}>
                                {choice.label}
                              </option>
                            ))}
                          </select>
                        ) : field.multiline ? (
                          <textarea
                            id={`${group.key}-${field.key}`}
                            className="field-input"
                            rows={3}
                            value={asText(values[field.key])}
                            onChange={(event) => setField(group.key, field.key, event.target.value)}
                          />
                        ) : (
                          <input
                            id={`${group.key}-${field.key}`}
                            type={field.number ? 'number' : 'text'}
                            className="field-input"
                            value={asText(values[field.key])}
                            onChange={(event) =>
                              setField(
                                group.key,
                                field.key,
                                field.number
                                  ? event.target.value === ''
                                    ? 0
                                    : Number(event.target.value)
                                  : event.target.value,
                              )
                            }
                          />
                        )}
                      </label>
                    ))}
                  </div>
                </section>
              )
            })()}

            <div className="mt-4 flex items-center justify-between gap-3">
              <button
                type="button"
                className="btn-ghost btn-sm disabled:cursor-not-allowed disabled:opacity-50"
                disabled={formPage === 0}
                onClick={() => setFormPage((page) => Math.max(0, page - 1))}
              >
                ← 上一页
              </button>
              <p className="font-mono text-[11px] text-muted">
                第 {formPage + 1} / {FORM_GROUPS.length} 页
              </p>
              <button
                type="button"
                className="btn-primary btn-sm disabled:cursor-not-allowed disabled:opacity-50"
                disabled={formPage === FORM_GROUPS.length - 1}
                onClick={() => setFormPage((page) => Math.min(FORM_GROUPS.length - 1, page + 1))}
              >
                下一页 →
              </button>
            </div>

            <p className="mt-4 text-[11px] leading-6 text-muted">
              改完不会自动上线。点右上角「预览改动」在本机确认，再点「更新发布」导出 zip 上传到 CloudBase。
            </p>
          </div>
        ) : null}

        {tab === 'photos' ? (
          <section className="mt-6 rounded-2xl border border-line bg-white/70 p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base">首页照片</h2>
                <p className="mt-1 text-[11px] text-muted">
                  照片会铺满存档墙，并在首屏轮换。第一张会优先作为背景，拖动顺序用上下按钮。
                </p>
              </div>
              <button type="button" className="btn-primary btn-sm" onClick={() => photoInputRef.current?.click()}>
                上传照片
              </button>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(event) => {
                  void handlePhotoUpload(event.target.files)
                  event.target.value = ''
                }}
              />
            </div>

            {photoError ? <p className="mt-3 text-xs text-brand-deep">{photoError}</p> : null}

            {paths.length === 0 ? (
              <p className="mt-6 rounded-xl border border-dashed border-line px-4 py-8 text-center text-xs text-muted">
                还没有照片。上传后会自动加入列表；站点原本 public/photos 里的照片也会自动载入。
              </p>
            ) : (
              <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {paths.map((path, index) => {
                  const name = photoName(path)
                  const src = stored[name]?.url || path
                  return (
                    <li key={`${path}-${index}`} className="overflow-hidden rounded-xl border border-line bg-white">
                      <div className="aspect-[4/5] overflow-hidden bg-ink-2">
                        <img src={src} alt={`照片 ${index + 1}`} className="h-full w-full object-cover" />
                      </div>
                      <div className="flex items-center justify-between gap-1 p-2 text-[11px]">
                        <span className="truncate text-muted">No.{String(index + 1).padStart(2, '0')}</span>
                        <span className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            className="rounded-md border border-line px-1.5 py-0.5 text-muted hover:text-cream disabled:opacity-30"
                            onClick={() => movePhoto(index, -1)}
                            disabled={index === 0}
                            aria-label="前移"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="rounded-md border border-line px-1.5 py-0.5 text-muted hover:text-cream disabled:opacity-30"
                            onClick={() => movePhoto(index, 1)}
                            disabled={index === paths.length - 1}
                            aria-label="后移"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            className="rounded-md border border-line px-1.5 py-0.5 text-brand-deep hover:bg-brand/10"
                            onClick={() => void removePhoto(index)}
                          >
                            删除
                          </button>
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        ) : null}

        {tab === 'review' ? <AdminReviewPanel token={currentPassword} /> : null}

        {tab === 'checkin' ? <AdminCheckinPanel token={currentPassword} /> : null}

        {tab === 'stats' ? <AdminStatsPanel token={currentPassword} /> : null}

        {tab === 'ai' ? <AdminAiPanel token={currentPassword} /> : null}

        {tab === 'publish' ? (
          <section className="mt-6 space-y-5">
            <div className="rounded-2xl border border-brand/40 bg-brand/10 p-5 md:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base">一键发布上线</h2>
                  <p className="mt-1.5 text-xs leading-6 text-muted">
                    把当前文案直接写入云端，访客刷新页面即可看到，不需要导出文件。
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-primary btn-sm disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={publishing}
                  onClick={() => void publishLive()}
                >
                  {publishing ? '正在发布…' : '一键发布上线'}
                </button>
              </div>
              {publishMessage ? <p className="mt-3 text-xs leading-5 text-brand-deep">{publishMessage}</p> : null}
            </div>

            <div className="rounded-2xl border border-line bg-white/70 p-5 md:p-6">
              <h2 className="font-display text-base">备份与发布</h2>
              <ol className="mt-3 space-y-1.5 text-xs leading-6 text-muted">
                <li>1. 「导出整站 zip」会把当前文案和照片打包备份到本机。</li>
                <li>2. 「只导出 content.json」用于只备份文案，体积最小。</li>
                <li>3. 需要把改动发到线上时，交给技术同学发布，或使用更新发布流程。</li>
              </ol>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="btn-primary" onClick={() => void exportZip()} disabled={exporting}>
                  {exporting ? '正在打包…' : '导出整站 zip'}
                </button>
                <button type="button" className="btn-ghost" onClick={downloadContentJson}>
                  只导出 content.json
                </button>
                <button type="button" className="btn-ghost" onClick={() => importInputRef.current?.click()}>
                  导入 content.json
                </button>
                <button type="button" className="btn-ghost" onClick={resetDraft}>
                  重新读取线上内容
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(event) => {
                    void importContentJson(event.target.files?.[0] ?? null)
                    event.target.value = ''
                  }}
                />
              </div>
              {exportMessage ? <p className="mt-3 text-xs leading-5 text-brand-deep">{exportMessage}</p> : null}
            </div>

            <details className="rounded-2xl border border-line bg-white/70 p-5 md:p-6">
              <summary className="cursor-pointer select-none font-display text-base text-cream">高级：直接编辑 JSON</summary>
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <label className="flex-1" htmlFor="advanced-group">
                  <span className="field-label">内容分组</span>
                  <select
                    id="advanced-group"
                    className="field-input"
                    value={advancedGroup}
                    onChange={(event) => chooseAdvancedGroup(event.target.value)}
                  >
                    {Object.keys(contentGroups).map((key) => (
                      <option key={key} value={key}>
                        {key}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className="btn-primary btn-sm" onClick={saveAdvanced}>
                  保存此组
                </button>
              </div>
              <textarea
                className="field-input mt-4 font-mono text-xs leading-5"
                rows={16}
                spellCheck={false}
                value={jsonText}
                onChange={(event) => setJsonText(event.target.value)}
              />
              {jsonError ? <p className="mt-2 text-xs text-brand-deep">JSON 有误：{jsonError}</p> : null}
              <p className="mt-3 text-[11px] leading-5 text-muted">
                打卡榜（weeklyBoard / allTimeBoard）、应援项目（projects）等复杂结构都在这里改。数组里增加一项就是新增一条。
              </p>
            </details>

            <div className="rounded-2xl border border-line bg-white/70 p-5 text-xs leading-6 text-muted md:p-6">
              <p className="text-cream">说明</p>
              <p className="mt-2">
                打包在浏览器里完成，照片和文案不会上传到任何服务器。开发模式（npm run dev）没有构建文件清单，无法导出整站 zip；部署后的线上后台可以正常导出。
              </p>
              <p className="mt-2">拍到新照片时：上传 → 调整顺序 → 导出备份，全程不需要改代码。</p>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  )
}
