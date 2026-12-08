import { useEffect, useRef } from 'react'

/**
 * 轻量氛围粒子：Canvas 2D 绘制的柔光点，缓慢上浮。
 * 不引入 3D 库，单帧只用一次 sprite 贴图，手机上开销很低。
 * 尊重 prefers-reduced-motion：只静态绘制一帧。
 */
export default function AmbientField({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // 预渲染一个柔光点，避免每帧重复创建径向渐变
    const SPRITE = 64
    const sprite = document.createElement('canvas')
    sprite.width = SPRITE
    sprite.height = SPRITE
    const sctx = sprite.getContext('2d')
    if (!sctx) return
    const grad = sctx.createRadialGradient(SPRITE / 2, SPRITE / 2, 0, SPRITE / 2, SPRITE / 2, SPRITE / 2)
    grad.addColorStop(0, 'rgba(255, 158, 182, 1)')
    grad.addColorStop(0.42, 'rgba(255, 158, 182, 0.34)')
    grad.addColorStop(1, 'rgba(255, 158, 182, 0)')
    sctx.fillStyle = grad
    sctx.fillRect(0, 0, SPRITE, SPRITE)

    type Dot = { x: number; y: number; r: number; vy: number; vx: number; alpha: number }
    let dots: Dot[] = []
    let width = 0
    let height = 0
    let raf = 0

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const count = width < 640 ? 18 : 34
      dots = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1.6 + Math.random() * 3.4,
        vy: -(0.06 + Math.random() * 0.18),
        vx: (Math.random() - 0.5) * 0.1,
        alpha: 0.16 + Math.random() * 0.32,
      }))
    }

    const draw = () => {
      ctx.clearRect(0, 0, width, height)
      for (const dot of dots) {
        ctx.globalAlpha = dot.alpha
        ctx.drawImage(sprite, dot.x - dot.r, dot.y - dot.r, dot.r * 2, dot.r * 2)
      }
      ctx.globalAlpha = 1
    }

    const tick = () => {
      for (const dot of dots) {
        dot.y += dot.vy
        dot.x += dot.vx
        if (dot.y < -12) {
          dot.y = height + 12
          dot.x = Math.random() * width
        }
        if (dot.x < -12) dot.x = width + 12
        if (dot.x > width + 12) dot.x = -12
      }
      draw()
      raf = window.requestAnimationFrame(tick)
    }

    resize()
    draw()
    if (!reduceMotion) raf = window.requestAnimationFrame(tick)

    const onResize = () => {
      resize()
      draw()
    }
    window.addEventListener('resize', onResize)

    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />
}
