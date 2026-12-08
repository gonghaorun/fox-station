import { useEffect, useRef } from 'react'

/**
 * 标语逐词点亮（landing-page-design B11）：
 * 文字初始约 28% 不透明度，滚动进入视口后逐词恢复，按阅读顺序发生。
 * 尊重 prefers-reduced-motion：直接呈现最终状态。
 */
const LINES: { text: string; accent?: boolean }[][] = [
  [{ text: '有了' }, { text: '爱狸' }, { text: '力量，' }],
  [{ text: '福克斯' }, { text: '发力' }, { text: '变强', accent: true }],
]

export default function TaglineReveal() {
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const words = Array.from(root.querySelectorAll<HTMLElement>('[data-word]'))
    if (words.length === 0) return

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      words.forEach((word) => word.classList.add('is-lit'))
      return
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.classList.add('is-lit')
          io.unobserve(entry.target)
        }
      },
      { rootMargin: '0px 0px -16% 0px', threshold: 0.4 },
    )
    words.forEach((word) => io.observe(word))
    return () => io.disconnect()
  }, [])

  return (
    <section aria-label="站点标语" className="relative w-full overflow-hidden">
      <div ref={rootRef} className="mx-auto w-full max-w-6xl px-5 md:px-8">
        <p className="font-mono text-xs tracking-[0.34em] text-brand-deep">HOLD THE LIGHT</p>
        <h2 className="art-title mt-5 max-w-[680px] font-display text-3xl leading-tight tracking-tight sm:text-4xl md:text-5xl">
          {LINES.map((line, lineIndex) => (
            <span key={lineIndex} className="block">
              {line.map((word) => (
                <span
                  key={`${lineIndex}-${word.text}`}
                  data-word
                  className={`tagline-word${word.accent ? ' accent' : ''}`}
                >
                  {word.text}
                </span>
              ))}
            </span>
          ))}
        </h2>
        <p className="mt-6 max-w-[560px] text-sm leading-7 text-muted">
          每天开播前的一点点等待，被她折成光，收进我们的相册。
        </p>
      </div>
    </section>
  )
}
