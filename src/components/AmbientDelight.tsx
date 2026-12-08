import { useEffect } from 'react'

/** 桌面端鼠标柔光：跟随指针的粉色光晕，营造浪漫氛围 */
export function PointerGlow() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const glow = document.createElement('div')
    glow.className = 'pointer-glow'
    glow.setAttribute('aria-hidden', 'true')
    document.body.appendChild(glow)

    let raf = 0
    let x = -600
    let y = -600

    const onMove = (event: PointerEvent) => {
      x = event.clientX
      y = event.clientY
      if (raf) return
      raf = window.requestAnimationFrame(() => {
        raf = 0
        glow.style.transform = `translate3d(${x - 260}px, ${y - 260}px, 0)`
      })
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      glow.remove()
    }
  }, [])

  return null
}

/** 点击可交互元素时迸发一簇粉色光点，给操作即时反馈 */
export function SparkBurst() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const onDown = (event: PointerEvent) => {
      const target = (event.target as HTMLElement | null)?.closest('button, a, [role="button"]')
      if (!target) return
      const rect = target.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      const count = 8

      for (let i = 0; i < count; i += 1) {
        const dot = document.createElement('span')
        dot.className = 'click-spark'
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4
        const distance = 16 + Math.random() * 22
        dot.style.left = `${cx}px`
        dot.style.top = `${cy}px`
        dot.style.setProperty('--dx', `${Math.cos(angle) * distance}px`)
        dot.style.setProperty('--dy', `${Math.sin(angle) * distance}px`)
        dot.style.animationDelay = `${i * 9}ms`
        document.body.appendChild(dot)
        window.setTimeout(() => dot.remove(), 780)
      }
    }

    window.addEventListener('pointerdown', onDown, { passive: true })
    return () => window.removeEventListener('pointerdown', onDown)
  }, [])

  return null
}
