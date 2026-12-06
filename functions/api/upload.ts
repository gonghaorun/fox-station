/**
 * 投稿接口：POST /api/upload
 * 文件写入 R2（绑定 UPLOADS），记录写入 D1（绑定 DB）。
 * 先审后发：记录默认 status = pending，文件不对外公开。
 */

type Env = {
  UPLOADS: R2Bucket
  DB: D1Database
}

type R2Bucket = {
  put: (key: string, value: ReadableStream | ArrayBuffer, options?: Record<string, unknown>) => Promise<unknown>
}

type D1Database = {
  prepare: (sql: string) => {
    bind: (...values: unknown[]) => { run: () => Promise<unknown> }
  }
}

const PHOTO_MAX = 10 * 1024 * 1024
const VIDEO_MAX = 30 * 1024 * 1024

function fail(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status })
}

function extOf(name: string, type: string) {
  const fromName = (name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  if (fromName && fromName.length <= 5) return fromName
  if (type.includes('png')) return 'png'
  if (type.includes('webp')) return 'webp'
  if (type.includes('jpeg') || type.includes('jpg')) return 'jpg'
  if (type.includes('quicktime')) return 'mov'
  if (type.includes('webm')) return 'webm'
  return 'bin'
}

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return fail('请求格式不正确')
  }

  const nickname = String(form.get('nickname') || '').trim()
  const kind = String(form.get('kind') || '')
  const eventName = String(form.get('event_name') || '').trim()
  const year = Number(form.get('year') || 0)
  const note = String(form.get('note') || '').trim()
  const videoUrl = String(form.get('video_url') || '').trim()
  const durationRaw = Number(form.get('duration') || 0)

  if (!nickname || nickname.length > 40) return fail('昵称不能为空且不超过 40 字')
  if (kind !== 'photo' && kind !== 'video') return fail('投稿类型不正确')
  if (!eventName || eventName.length > 60) return fail('所属活动不正确')
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return fail('年份不正确')
  if (note.length > 500) return fail('说明不超过 500 字')

  if (kind === 'video' && !videoUrl && !(form.get('file') instanceof File)) {
    return fail('请粘贴视频链接或选择视频文件')
  }
  if (kind === 'photo' && !(form.get('file') instanceof File)) {
    return fail('请选择要上传的照片')
  }

  let filePath: string | null = null
  let fileSize: number | null = null

  const file = form.get('file')
  if (file instanceof File && file.size > 0) {
    if (kind === 'photo') {
      if (!file.type.startsWith('image/')) return fail('只支持图片文件')
      if (file.size > PHOTO_MAX) return fail('图片不能超过 10MB')
    } else {
      if (!file.type.startsWith('video/')) return fail('只支持视频文件')
      if (file.size > VIDEO_MAX) return fail('视频不能超过 30MB')
    }

    const ext = extOf(file.name, file.type)
    const key = `${kind}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`
    await env.UPLOADS.put(key, file.stream(), {
      httpMetadata: { contentType: file.type || 'application/octet-stream' },
      customMetadata: { nickname },
    })
    filePath = key
    fileSize = file.size
  }

  const duration = kind === 'video' && durationRaw > 0 ? Math.round(durationRaw) : null

  await env.DB.prepare(
    `insert into submissions (nickname, kind, event_name, year, note, file_path, video_url, duration, file_size)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      nickname,
      kind,
      eventName,
      year,
      note || null,
      filePath,
      kind === 'video' && videoUrl ? videoUrl : null,
      duration,
      fileSize,
    )
    .run()

  return Response.json({ ok: true })
}
