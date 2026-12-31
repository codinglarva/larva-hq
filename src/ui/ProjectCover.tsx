import { useLayoutEffect, useRef } from 'react'
import vault from '../assets/private-cover.svg'
import { COVER_H, COVER_W, paintLandscape } from './paintLandscape'

/** 화면에 있는 동안에는 ID가 바뀔 때만 표지를 다시 그린다. */
export function ProjectCover({ id }: { id: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    paintLandscape(id, (x, y, w, h, color) => {
      ctx.fillStyle = color
      ctx.fillRect(x, y, w, h)
    })
  }, [id])

  if (id === '비공개 프로젝트') return <img className="pixel" alt="" src={vault} width={COVER_W} height={COVER_H} />
  return <canvas className="pixel" aria-hidden="true" ref={canvas} width={COVER_W} height={COVER_H} />
}
