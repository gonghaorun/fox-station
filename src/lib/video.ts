/**
 * 浏览器端视频压缩：用 ffmpeg.wasm 把视频压到 1080p / H.264，减小体积后再上传。
 * 引擎按需加载（约 31MB），加载或转码失败时由调用方回退为原视频。
 */

const MAX_EDGE = 1920
const CRF = 26

type VideoMeta = { width: number; height: number; duration: number }

function probeVideo(file: File): Promise<VideoMeta> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const el = document.createElement('video')
    el.preload = 'metadata'
    el.muted = true
    const done = (fn: () => void) => {
      URL.revokeObjectURL(url)
      el.removeAttribute('src')
      fn()
    }
    el.onloadedmetadata = () => {
      const meta = { width: el.videoWidth, height: el.videoHeight, duration: el.duration }
      done(() => (meta.width && meta.height ? resolve(meta) : reject(new Error('无法读取视频尺寸'))))
    }
    el.onerror = () => done(() => reject(new Error('无法读取视频')))
    el.src = url
  })
}

function even(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2)
}

let engine: Promise<unknown> | null = null

async function loadEngine() {
  if (!engine) {
    engine = (async () => {
      const { FFmpeg } = await import('@ffmpeg/ffmpeg')
      const { toBlobURL } = await import('@ffmpeg/util')
      const base = new URL('ffmpeg/', document.baseURI).href
      const instance = new FFmpeg()
      await instance.load({
        coreURL: await toBlobURL(`${base}ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${base}ffmpeg-core.wasm`, 'application/wasm'),
      })
      return instance
    })()
    engine.catch(() => {
      engine = null
    })
  }
  return engine as Promise<import('@ffmpeg/ffmpeg').FFmpeg>
}

/** 压缩视频；失败时抛错，由调用方决定是否回退原文件 */
export async function compressVideo(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<File> {
  const meta = await probeVideo(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(meta.width, meta.height))
  const vf =
    scale < 1
      ? `scale=${even(meta.width * scale)}:${even(meta.height * scale)}`
      : 'scale=trunc(iw/2)*2:trunc(ih/2)*2'

  const ffmpeg = await loadEngine()
  const { fetchFile } = await import('@ffmpeg/util')

  const onEvent = ({ progress }: { progress: number }) => {
    if (onProgress) onProgress(Math.round(Math.max(0, Math.min(0.99, progress)) * 100))
  }
  ffmpeg.on('progress', onEvent)

  try {
    await ffmpeg.writeFile('input', await fetchFile(file))
    await ffmpeg.exec([
      '-i',
      'input',
      '-vf',
      vf,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      String(CRF),
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      'output.mp4',
    ])
    const data = (await ffmpeg.readFile('output.mp4')) as Uint8Array
    onProgress?.(100)
    const blob = new Blob([new Uint8Array(data)], { type: 'video/mp4' })
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'video'}.mp4`, { type: 'video/mp4' })
  } finally {
    ffmpeg.off('progress', onEvent)
    await ffmpeg.deleteFile('input').catch(() => undefined)
    await ffmpeg.deleteFile('output.mp4').catch(() => undefined)
  }
}

/** 小于该体积的视频不做压缩，避免白等 */
export const COMPRESS_THRESHOLD = 6 * 1024 * 1024

/** 超过该体积不再压缩（手机转码太慢），直接上传原片，只截封面 */
export const COMPRESS_MAX = 40 * 1024 * 1024

/** 允许上传的视频体积上限 */
export const VIDEO_MAX = 100 * 1024 * 1024

/** 从视频里截一帧做封面（约 1 秒处），失败返回 null */
export function captureVideoCover(file: File): Promise<File | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const el = document.createElement('video')
    el.preload = 'metadata'
    el.muted = true
    el.playsInline = true

    const cleanup = () => {
      URL.revokeObjectURL(url)
      el.removeAttribute('src')
    }

    el.onloadedmetadata = () => {
      const target = Math.min(Math.max(0.3, el.duration * 0.1), 2)
      el.onseeked = () => {
        try {
          const maxWidth = 1280
          const scale = Math.min(1, maxWidth / Math.max(1, el.videoWidth))
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(2, Math.round(el.videoWidth * scale))
          canvas.height = Math.max(2, Math.round(el.videoHeight * scale))
          const ctx = canvas.getContext('2d')
          if (!ctx) {
            cleanup()
            resolve(null)
            return
          }
          ctx.drawImage(el, 0, 0, canvas.width, canvas.height)
          canvas.toBlob(
            (blob) => {
              cleanup()
              resolve(
                blob
                  ? new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'cover'}.jpg`, { type: 'image/jpeg' })
                  : null,
              )
            },
            'image/jpeg',
            0.85,
          )
        } catch {
          cleanup()
          resolve(null)
        }
      }
      try {
        el.currentTime = target
      } catch {
        cleanup()
        resolve(null)
      }
    }
    el.onerror = () => {
      cleanup()
      resolve(null)
    }
    el.src = url
  })
}
