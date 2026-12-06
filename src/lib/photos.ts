import { photoList } from '../content'
import { getStoredPhoto } from './photoStore'

// 换照片：把图片放进 public/photos/ 目录，命名 1.jpg、2.jpg、3.jpg …（支持 jpg/jpeg/png/webp，最多 12 张）
// 也可以用 #/admin 后台上传，后台会把照片写进 content.json 的 photos 列表。
const PHOTO_SLOTS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']
const PHOTO_EXTS = ['jpg', 'jpeg', 'png', 'webp']

const avatarPlaceholder = (from: string, mid: string, to: string, char: string) =>
  `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${from}"/><stop offset="55%" stop-color="${mid}"/><stop offset="100%" stop-color="${to}"/></linearGradient><radialGradient id="glow" cx="50%" cy="45%" r="50%"><stop offset="0%" stop-color="%23fff" stop-opacity="0.55"/><stop offset="100%" stop-color="%23fff" stop-opacity="0"/></radialGradient></defs><rect width="200" height="200" rx="100" fill="url(%23g)"/><rect width="200" height="200" rx="100" fill="url(%23glow)"/><text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" font-family="Songti SC, STSong, serif" font-size="108" font-weight="700" fill="%23fff">${char}</text></svg>`

export const FALLBACK_PHOTOS: string[] = [
  avatarPlaceholder('%23ffb6c9', '%23ff9bb3', '%23e67a94', '狸'),
  avatarPlaceholder('%23ffc9d6', '%23ffabbf', '%23f08aa0', '子'),
  avatarPlaceholder('%23ffd9e2', '%23ffb6c9', '%23ff8da9', '♡'),
  avatarPlaceholder('%23f9c1d4', '%23f49ab4', '%23dd7290', '♪'),
]

let photoPromise: Promise<string[]> | null = null

// 后台上传的照片只存在本机 IndexedDB 里，预览时用 blob URL 代替线上的 /photos/xxx
async function materialize(list: string[]): Promise<string[]> {
  return Promise.all(
    list.map(async (src) => {
      if (!src.startsWith('/photos/')) return src
      const blob = await getStoredPhoto(src.slice('/photos/'.length))
      return blob ? URL.createObjectURL(blob) : src
    }),
  )
}

export function discoverPhotos() {
  // 后台配置过照片列表时直接使用（本机上传的照片会从 IndexedDB 取）
  if (photoList.length > 0) {
    if (!photoPromise) photoPromise = materialize(photoList)
    return photoPromise
  }

  if (!photoPromise) {
    // 两阶段探测：先并行试所有槽位的 .jpg（最常见，请求少命中快），
    // 未命中的槽位再串行补试其他扩展名，最大限度减少 404。
    photoPromise = (async () => {
      const tryOne = (name: string, ext: string) =>
        new Promise<string | null>((resolve) => {
          const img = new Image()
          img.onload = () => resolve(`/photos/${name}.${ext}`)
          img.onerror = () => resolve(null)
          img.src = `/photos/${name}.${ext}`
        })

      // 第一阶段：所有槽位一起试 .jpg
      const jpgResults = await Promise.all(PHOTO_SLOTS.map((name) => tryOne(name, 'jpg')))
      const list: string[] = []
      const missing: string[] = []
      PHOTO_SLOTS.forEach((name, i) => {
        const hit = jpgResults[i]
        if (hit) list.push(hit)
        else missing.push(name)
      })

      // 第二阶段：对没命中的槽位补试 jpeg / png / webp（非常快，一般没人用）
      for (const name of missing) {
        for (const ext of PHOTO_EXTS.slice(1)) {
          const hit = await tryOne(name, ext)
          if (hit) {
            list.push(hit)
            break
          }
        }
      }

      return list.length > 0 ? list : FALLBACK_PHOTOS
    })()
  }
  return photoPromise
}
