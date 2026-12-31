import type { RoleId, Staff } from '../assets/staff'
import type { Status } from '../domain/types'
import { paintDeskProp } from './deskProps'
import type { Rect } from './painter'

type BoardPainter = (R: Rect, x: number, y: number) => void

/** 직원별 핀보드 내용 */
const BOARD: Record<RoleId, BoardPainter> = {
 analyst:(R,x,y)=>{R(x+2,y+2,5,5,'#F3D38C');R(x+9,y+3,5,5,'#F1E6C8');R(x+4,y+9,5,5,'#F2B89F');R(x+17,y+2,8,6,'#F1E6C8');R(x+18,y+4,6,1,'#8b7f62');R(x+18,y+6,4,1,'#8b7f62');R(x+27,y+2,5,5,'#F3D38C')},
 architect:(R,x,y)=>{R(x+2,y+2,13,11,'#35576A');R(x+4,y+4,5,3,'#9BDCF6');R(x+10,y+8,4,3,'#9BDCF6');R(x+6,y+7,1,3,'#cfe9f5');R(x+6,y+9,4,1,'#cfe9f5');R(x+17,y+2,15,6,'#35576A');R(x+19,y+4,4,2,'#9BDCF6');R(x+26,y+4,4,2,'#9BDCF6');R(x+23,y+5,3,1,'#cfe9f5')},
 designer:(R,x,y)=>{['#F28C89','#F3D38C','#A2E4C5','#9BDCF6','#D7B9F5'].forEach((c,i)=>R(x+17+i*3,y+2,2,6,c));R(x+2,y+2,12,10,'#F1E6C8');R(x+3,y+3,10,8,'#D7B9F5');R(x+5,y+7,3,4,'#5F4C72');R(x+8,y+5,4,6,'#8d74a8')},
 implementer:(R,x,y)=>{R(x+2,y+2,13,11,'#0A1912');R(x+3,y+4,6,1,'#ADED84');R(x+3,y+6,9,1,'#6fae58');R(x+5,y+8,5,1,'#6fae58');R(x+3,y+10,3,1,'#ADED84');R(x+18,y+2,6,6,'#A2E4C5');R(x+26,y+3,6,5,'#F3D38C')},
 verifier:(R,x,y)=>{R(x+2,y+2,12,11,'#F1E6C8');for(let i=0;i<4;i++){R(x+4,y+4+i*2,1,1,i==2?'#B3312F':'#3F7353');R(x+6,y+4+i*2,6,1,'#8b7f62')}R(x+17,y+2,15,6,'#F1E6C8');R(x+19,y+4,2,2,'#3F7353');R(x+23,y+4,2,2,'#3F7353');R(x+27,y+4,2,2,'#F3D38C')},
 reviewer:(R,x,y)=>{R(x+2,y+2,13,11,'#16251D');R(x+3,y+4,8,1,'#F28C89');R(x+3,y+6,10,1,'#ADED84');R(x+3,y+8,6,1,'#ADED84');R(x+3,y+10,9,1,'#F28C89');R(x+18,y+2,14,6,'#A9C4F5');R(x+20,y+4,10,1,'#384C72');R(x+20,y+6,6,1,'#384C72')},
}

function deskExtras(R: Rect, s: Staff, x: number, y: number) {
  // 칸막이 겸 핀보드
  R(x+7,y-39,38,27,'#3d2a1a');R(x+8,y-38,36,25,s.dark);R(x+8,y-38,36,1,s.accent+'66');
  BOARD[s.id](R,x+9,y-37);
  R(x+42,y-2,7,8,'#1b2a22');R(x+43,y-1,5,6,'#2B4C39'); // 휴지통
}

/** 새 소품과 겹치지 않도록 기존 문구류는 모니터 오른쪽에 놓는다. */
function paintStationery(R: Rect, id: RoleId, x: number, y: number, t: number) {
  if(id==='analyst'){R(x+19,y-15,4,4,'#F1E6C8');R(x+19,y-16,4,1,'#F3D38C')}
  if(id==='architect'){R(x+18,y-17,2,6,'#35576A');R(x+20,y-16,3,5,'#9BDCF6')}
  if(id==='designer'){R(x+19,y-16,1,5,'#D7B9F5');R(x+21,y-17,1,6,'#F3D38C');R(x+18,y-12,5,2,'#5F4C72')}
  if(id==='implementer'){R(x+18,y-15,5,4,'#F1E6C8');R(x+23,y-14,1,2,'#F1E6C8');const k=(t*.9)%1;if(k<.7)R(x+20,y-18-k*4,1,2,'#F1E6C8aa')}
  if(id==='verifier'){R(x+18,y-16,5,5,'#F2B89F');R(x+19,y-15,3,1,'#704F43');R(x+19,y-13,2,1,'#704F43')}
  if(id==='reviewer'){R(x+17,y-13,7,2,'#A9C4F5');R(x+18,y-15,6,2,'#F3D38C');R(x+17,y-17,6,2,'#F28C89')}
}

/**
 * 책상 한 벌. (x, y)는 책상 앞면 왼쪽 위 기준점이다.
 * away: 주인이 자리에 없음. t: 애니메이션 시간(초).
 */
export function paintDesk(R: Rect, s: Staff, x: number, y: number, status: Status, away: boolean, t: number) {
  deskExtras(R,s,x,y);
  // chair cushion
  R(x-13-16,y-3,30,6,'#00000022');R(x-13-15,y-4,28,6,s.dark);R(x-13-15,y-4,28,1,s.accent+'88');
  // desk top + front
  R(x-1,y-13,44,13,'#5d4027');R(x,y-12,42,10,'#C89B6A');R(x,y-12,42,1,'#E2BE8E');R(x,y-3,42,1,'#A97C50');
  R(x,y-2,42,8,'#7A5232');R(x+2,y,16,5,'#6a462a');R(x+24,y,16,5,'#6a462a');R(x+9,y+2,2,1,'#C89B6A');R(x+31,y+2,2,1,'#C89B6A');
  R(x+1,y+6,2,2,'#3d2a1a');R(x+39,y+6,2,2,'#3d2a1a');
  // nameplate
  R(x+2,y-5,7,2,s.accent);
  paintDeskProp(R, s.id, x, y)
  // monitor
  const mx=x+24,my=y-27;R(mx+6,my+13,4,3,'#1b2a22');R(mx+3,my+16,10,1,'#1b2a22');
  R(mx-1,my-1,18,15,'#0A1912');R(mx,my,16,13,'#22352b');
  paintStationery(R, s.id, x + 14, y + 7, t)
  const on=!away&&status!=='unknown'&&status!=='idle';
  const sx=mx+1,sy=my+1,sw=14,sh=11;
  if(!on){R(sx,sy,sw,sh,'#111d17');if(status==='unknown')R(sx+6,sy+5,2,1,'#3b4a42');else if(away&&status!=='idle'){R(sx,sy,sw,sh,'#15261d');R(sx+2+((t*2|0)%9),sy+5,2,1,'#3F7353')}}
  else if(status==='working'){R(sx,sy,sw,sh,'#12301f');const k=(t*5)|0;for(let i=0;i<5;i++){const w=3+((i*5+((k/ (i+2))|0)*3)%9);R(sx+1+(i%2),sy+1+i*2,w,1,i==4?'#F4FFE8':'#ADED84')}if(k%2)R(sx+2+((k*3)%10),sy+9,1,1,'#F4FFE8')}
  else if(status==='review'){R(sx,sy,sw,sh,'#1c3442');for(let i=0;i<4;i++)R(sx+2,sy+2+i*2,6+(i*3)%5,1,'#9BDCF6')}
  else if(status==='done'){R(sx,sy,sw,sh,'#3a3317');const c='#F3D38C';R(sx+3,sy+5,1,1,c);R(sx+4,sy+6,1,1,c);R(sx+5,sy+7,1,1,c);R(sx+6,sy+6,1,1,c);R(sx+7,sy+5,1,1,c);R(sx+8,sy+4,1,1,c);R(sx+9,sy+3,1,1,c)}
  else if(status==='waiting'){R(sx,sy,sw,sh,'#3d2a10');R(sx+2,sy+3,8,1,'#FFB86B');R(sx+2,sy+6,5,1,'#FFB86B');if((t*2|0)%2)R(sx+8,sy+6,2,1,'#FFF1D6')}
  else if(status==='error'){const f=(t*3|0)%2;R(sx,sy,sw,sh,f?'#5a1f1f':'#3a1616');R(sx+6,sy+2,2,5,'#F28C89');R(sx+6,sy+8,2,2,'#F28C89')}
}

export function paintReviewBench(R: Rect, t: number, active: boolean) {
  R(375, 257, 39, 86, '#614a3b55')
  R(375, 254, 38, 86, '#4d3725')
  R(376, 255, 36, 79, '#f9ebcf')
  R(376, 334, 36, 5, '#bd8953')
  R(381, 263, 26, 53, '#ceb690')
  R(382, 264, 24, 51, active ? '#fff2cf' : '#e3d7b5')
  if (active) R(383, 266, 22, 46, '#fffbe6')
  R(388, 278, 14, 21, '#9d683d')
  R(389, 279, 12, 19, '#deb079')
  R(388, 286, 14, 3, '#f0cf97')
  R(391, 291, 5, 4, '#fff4cf')

  // 검수대의 관절 조명과 체크리스트
  R(378, 256, 2, 19, '#253831')
  R(378, 256, 12, 2, '#253831')
  R(388, 256, 8, 5, '#443c2f')
  R(389, 257, 6, 4, active ? '#f6cf63' : '#5d6b63')
  R(391, 248, 5, 6, '#6a4932')
  R(384, 321, 9, 7, '#769480')
  R(386, 322, 6, 4, '#c6e1c7')
  R(398, 321, 7, 6, '#ceded2')

  R(385, 225, 18, 25, '#4b3520')
  R(386, 226, 16, 23, '#f5e4bf')
  R(391, 224, 6, 3, '#895839')
  const checked = active ? Math.floor(t * 0.8) % 5 : 0
  for (let i = 0; i < 4; i++) {
    R(388, 230 + i * 4, 2, 2, i < checked ? '#3f7353' : '#b9ad8c')
    R(392, 230 + i * 4, 7 - (i % 2) * 2, 1, '#887856')
  }
}
