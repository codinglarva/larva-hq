import { useEffect, useState } from 'react'
import { youtubeLink } from './youtube'
import './radio.css'

// 패널 여백, 제목과 하단 버튼을 제외하고도 200 × 200 이상의 보이는 공간이 필요하다.
const playerSpace = '(min-width: 280px) and (min-height: 480px)'

/** 패널을 닫으면 입력값과 플레이어가 함께 사라진다. */
export function Radio({ stopMusic }: { stopMusic: () => void }) {
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const [fits, setFits] = useState(() => matchMedia(playerSpace).matches)
  const link = youtubeLink(value)

  useEffect(() => {
    const space = matchMedia(playerSpace)
    const close = () => setOpen(false)
    const onResize = () => {
      setFits(space.matches)
      if (!space.matches) close()
    }
    const onVisibility = () => { if (document.hidden) close() }
    space.addEventListener('change', onResize)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', close)
    return () => {
      space.removeEventListener('change', onResize)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', close)
    }
  }, [])

  const embed = open && fits && link?.embed
  function openOriginal() {
    setOpen(false)
    stopMusic()
  }

  return (
    <div className="radio">
      {embed ? (
        <iframe title="YouTube 플레이어" src={embed} allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media" />
      ) : (
        <>
          <label>
            YouTube 또는 YouTube Music 공유 링크
            <input type="url" value={value} autoComplete="off" spellCheck={false} placeholder="공유 링크 붙여넣기"
              onChange={(e) => setValue(e.target.value)} aria-invalid={!!value && !link} />
          </label>
          <p role="status">
            {value && !link ? '공식 HTTPS 영상이나 재생목록 링크를 확인해 주세요.'
              : !link ? '외부 음악을 열면 사옥 배경음이 꺼져요. 링크는 저장하지 않아요.'
              : !link.embed ? '새 탭의 YouTube Music에서 재생과 음량을 조절하세요. 사옥 배경음은 꺼져요.'
              : !fits ? '화면이 작아 원본에서만 열 수 있어요. 사옥 배경음은 꺼져요.'
              : '사옥 배경음은 꺼져요. 패널을 닫거나 탭을 떠나면 플레이어도 닫혀요.'}
          </p>
        </>
      )}
      {link && (
        <div className="radio-actions">
          {link.embed && fits && (
            <button type="button" onClick={() => {
              if (open) setOpen(false)
              else if (!document.hidden) {
                stopMusic()
                setOpen(true)
              }
            }}>{open ? '플레이어 닫기' : '플레이어 열기'}</button>
          )}
          <a href={link.original} target="_blank" rel="noopener noreferrer" onClick={openOriginal}
            onAuxClick={(e) => { if (e.button === 1) openOriginal() }}>
            {link.embed ? '원본에서 열기' : '새 탭에서 열기'} <span aria-hidden="true">↗</span>
          </a>
        </div>
      )}
    </div>
  )
}
