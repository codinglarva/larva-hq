import { STAFF, SPRITE_H, SPRITE_W, type RoleId } from '../assets/staff'

/** 직원 스프라이트. 정수 배율로만 키운다. */
export function Sprite({ id, scale }: { id: RoleId; scale: number }) {
  const s = STAFF.find((x) => x.id === id)!
  return <img src={s.sprite} alt="" className="pixel flex-none" width={SPRITE_W * scale} height={SPRITE_H * scale} />
}
