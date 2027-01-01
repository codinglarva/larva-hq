import { useEffect, useRef } from 'react'
import { STAFF } from '../assets/staff'
import type { Article } from '../data/edition'
import { paintLandscape } from './paintLandscape'

const ink = '#172c32', jade = '#347769', paper = '#fae6b9', gold = '#eba550', red = '#d25038'
const labels = { animation: '애니메이션 편집', security: '보안 점검', ai: '인공지능 연구' }

function drawPress(canvas: HTMLCanvasElement, topic: Article['topic']) {
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  const box = (x: number, y: number, w: number, h: number, color = ink) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  const sky = document.createElement('canvas')
  sky.width = 192
  sky.height = 76
  const backdrop = sky.getContext('2d')!
  paintLandscape('lo1_c08464a7f192c071db419ed1ab183ac1', (x, y, w, h, color) => {
    backdrop.fillStyle = color
    backdrop.fillRect(x, y, w, h)
  })
  const sprite = new Image()
  sprite.src = STAFF[2].sprite
  const frame = (t: number) => {
    box(0, 0, 360, 119, '#aac1a0')
    for (let x = 0; x < 360; x += 4) for (let y = 0; y < 96; y += 4) box(x + y % 3, y, 1, 1, '#9cb599')
    box(0, 99, 360, 20, jade)
    box(0, 96, 360, 4)
    for (const x of [14, 283]) {
      box(x, 7, 64, 71)
      box(x + 3, 10, 58, 65, paper)
      for (let i = 0; i < 8; i++) box(x + 6, 14 + i * 7, 52, 2, '#cd9b62')
      box(x + 30, 9, 4, 67)
      box(x, 49, 63, 3)
    }
    // 책상 위 편집 모니터. 그날의 기사에 맞춰 화면만 바꾼다.
    box(134, 85, 50, 20); box(120, 102, 78, 5)
    box(58, 6, 203, 87); box(61, 9, 197, 81, paper); box(64, 12, 191, 74)
    for (let i = 0; i < 4; i++) {
      box(230, 16 + 14 * i, 21, 11, i === 1 ? gold : jade)
      box(232, 18 + 14 * i, 5, 7, paper); box(239, 20 + 14 * i, 9, 2)
    }
    if (topic === 'animation') {
      ctx.drawImage(sky, 68, 16, 159, 52)
      if (sprite.naturalWidth) ctx.drawImage(sprite, 80 + Math.floor((t * 16) % 84), 33 + Math.round(Math.sin(t * 5) * 3), 58, 32)
    } else {
      for (let i = 0; i < 26; i++) {
        const h = 5 + Math.round(11 * (1 + Math.sin(i * 1.2 + t * 2)))
        box(69 + i * 6, 56 - h, 4, h, jade)
      }
      if (topic === 'security') {
        box(129, 19, 36, 25, paper); box(134, 24, 26, 20)
        box(123, 34, 48, 29, gold); box(144, 41, 7, 15); box(142, 41, 11, 8)
      } else {
        box(114, 18, 66, 47, jade); box(118, 22, 58, 39)
        box(129, 30, 20, 5, paper); box(129, 34, 5, 19, paper); box(144, 34, 5, 19, paper)
        box(133, 40, 12, 4, paper); box(157, 30, 6, 23, gold)
      }
    }
    for (let i = 0; i < 15; i++) box(68 + 12 * i, 72, 10, 10, i % 3 ? jade : gold)
    box(68 + Math.floor(t * 34) % 178, 69, 2, 15, red)
    box(87, 107, 140, 9); box(90, 108, 134, 5, paper)
    for (let i = 1; i < 16; i++) box(90 + i * 8, 108, 2, 4)
    // 헤드폰을 쓴 편집자와 커피
    box(251, 103, 92, 16); box(255, 106, 84, 13, red)
    box(274, 43, 14, 15); box(276, 46, 10, 12, gold)
    box(320, 39, 13, 20); box(323, 42, 7, 16, gold)
    box(254, 56, 84, 46); box(247, 63, 98, 32); box(257, 59, 78, 40, gold)
    box(250, 66, 92, 26, gold); box(258, 62, 49, 34, paper); box(253, 69, 57, 20, paper)
    for (const x of [262, 282]) box(x, 70, 5, t % 4 > 3.8 ? 2 : 9)
    box(260, 84, 9, 4, red); box(286, 84, 9, 4, red)
    box(299, 52, 24, 10); box(304, 54, 16, 6, jade)
    box(298, 62, 20, 29); box(301, 64, 14, 24, jade); box(305, 68, 6, 14, paper)
    box(6, 80, 23, 22); box(8, 82, 19, 18, paper); box(29, 82, 8, 14); box(29, 85, 5, 7, '#aac1a0')
    for (let i = 0; i < 16; i++) box(13 + Math.round(2 * Math.sin(t * 3 + i / 3)), 76 - i, 2, 1, paper)
  }
  sprite.onload = () => frame(0)
  frame(0)
  return { frame, stop: () => { sprite.onload = null } }
}

export function PressArt({ topic, still }: { topic: Article['topic']; still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const art = drawPress(ref.current!, topic)
    const timer = still ? undefined : setInterval(() => { if (!document.hidden) art.frame(performance.now() / 1000) }, 100)
    return () => { clearInterval(timer); art.stop() }
  }, [topic, still])
  return <canvas className="pixel" ref={ref} width={360} height={119} role="img" aria-label={labels[topic] + ' 작업실 픽셀 삽화'} />
}
