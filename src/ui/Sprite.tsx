import owner from '../assets/sprites/owner.svg'
import { STAFF, SPRITE_H, SPRITE_W, type RoleId } from '../assets/staff'

/** 사옥에서 쓰는 48px 캔버스의 오른쪽 투명 여백을 목록과 사원증에서는 잘라 낸다. */
export function Sprite({ id, scale }: { id: RoleId | 'owner'; scale: number }) {
  const sprite = id === 'owner' ? owner : STAFF.find((x) => x.id === id)!.sprite
  return (
    <span className="staff-sprite" style={{ width: 34 * scale }}>
      <img src={sprite} alt="" className="pixel max-w-none" width={SPRITE_W * scale} height={SPRITE_H * scale} />
    </span>
  )
}
