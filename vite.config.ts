import { readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

// 构建后生成 dist/asset-manifest.json，后台导出整站 zip 时按清单逐个读取文件
function assetManifest(): Plugin {
  let outDir = ''
  return {
    name: 'asset-manifest',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const files: string[] = []
      const walk = (dir: string) => {
        for (const entry of readdirSync(dir)) {
          const full = join(dir, entry)
          if (statSync(full).isDirectory()) {
            walk(full)
          } else {
            const name = relative(outDir, full).split('\\').join('/')
            if (name !== 'asset-manifest.json' && !name.endsWith('.map')) files.push(name)
          }
        }
      }
      walk(outDir)
      files.sort()
      writeFileSync(join(outDir, 'asset-manifest.json'), JSON.stringify(files, null, 2))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), assetManifest()],
  // ffmpeg.wasm 内部用 new Worker(new URL(...)) 定位 worker，交给 Vite 处理，避免预打包后路径失效
  optimizeDeps: { exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'] },
})
