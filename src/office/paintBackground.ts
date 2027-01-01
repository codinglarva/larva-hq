import { STAFF } from '../assets/staff'
import { OFFICE_H, OFFICE_W, OWNER_WALL_X, PARTITION_SPANS, PARTITION_X, SPOTS } from '../assets/layout'
import { OWNER_WINDOW, WINDOW_XS } from './daylight'
import { paintCafe } from './paintCafe'
import { book, cup, floorLamp, loungeChair, palm, plant, rug, shelf, teaTable } from './paintDecor'
import { paintOwnerDesk } from './paintOwner'
import type { Rect } from './painter'

/** 바닥과 가구는 한 번만 그린다. 하늘과 커피 김은 시간에 맞춰 따로 갱신한다. */
export function paintBackground(R: Rect) {
  paintFloor(R)
  paintWall(R)
  paintWorkArea(R)
  paintMeetingRoom(R)
  paintLounge(R)
  paintCafe(R)
  paintReviewRoom(R)
  paintOwnerOffice(R)
  paintOwnerDesk(R)
  paintGuestLounge(R)
  paintPartition(R, PARTITION_X)
  paintPartition(R, OWNER_WALL_X)
}

export function paintOfficeDetails(R: Rect, t: number) {
  // 카페 카운터의 찻잔에서 올라오는 김
  for (let i = 0; i < 2; i++) {
    const k = (t * 0.65 + i * 0.48) % 1
    R(264 + i * 3 + Math.round(Math.sin(6 * k)), 262 - Math.floor(k * 10), 1, 2, k < 0.7 ? '#ffefd899' : '#fff6de44')
  }
}

function paintFloor(R: Rect) {
  R(0, 54, OFFICE_W, OFFICE_H - 54, '#a47a50')
  for (let y = 54; y < OFFICE_H; y += 10) {
    R(0, y, OFFICE_W, 1, '#8f6841')
    for (let x = Math.floor(y / 10) % 2 ? 0 : 27; x < OFFICE_W; x += 54) {
      R(x, y, 1, Math.min(10, OFFICE_H - y), '#8f6841')
      const grain = x + ((y * 17 + x * 3) % 35) + 4
      if (grain < OFFICE_W) R(grain, y + 3, Math.min(6, OFFICE_W - grain), 1, '#b18557')
    }
  }
}

function paintPartition(R: Rect, x: number) {
  const [[top, height], [bottom, lowerHeight]] = PARTITION_SPANS
  const start = x === OWNER_WALL_X ? 0 : top
  const end = top + height
  for (const [y, h] of [[start, end - start], [bottom, lowerHeight]]) {
    R(x - 3, y, 7, h, '#4b3226')
    R(x - 2, y, 3, h, '#a5774c')
    R(x - 2, y, 1, h, '#d3ad74')
    R(x + 2, y, 3, h, '#422b1e4d')
    for (let i = y + 10; i < y + h; i += 24) R(x - 2, i, 3, 1, '#805434')
  }
  for (const y of [end - 4, bottom - 3]) {
    R(x - 5, y, 11, 7, '#523622')
    R(x - 4, y, 9, 5, '#b58a53')
    R(x - 3, y + 1, 7, 2, '#eaca86')
  }
  if (x === OWNER_WALL_X) {
    R(x - 3, end + 3, 6, bottom - end - 6, '#bd9059')
    for (let y = end + 7; y < bottom - 3; y += 6) R(x - 3, y, 6, 1, '#f5d38c')
  }
}

function paintWall(R: Rect) {
  R(0, 0, OWNER_WALL_X, 52, '#1E3A2B')
  for (let x = 0; x < OWNER_WALL_X; x += 24) R(x, 0, 1, 46, '#193225')
  R(0, 0, OWNER_WALL_X, 3, '#142A1F')
  R(0, 44, OWNER_WALL_X, 2, '#2B4C39')
  R(0, 46, OWNER_WALL_X, 6, '#6E4B2E')
  R(0, 46, OWNER_WALL_X, 1, '#8A6240')
  R(0, 52, OWNER_WALL_X, 2, '#7c5a3a')
  // 창틀. 유리 안쪽 풍경은 시각에 따라 daylight.ts가 그린다.
  for (const wx of WINDOW_XS) {
    R(wx - 2, 8, 48, 30, '#0E1C15')
    R(wx - 3, 36, 50, 3, '#8A6240')
  }
  // studio sign frame
  R(280, 10, 20, 24, '#6E4B2E')
  R(282, 12, 16, 20, '#F1E6C8')
  R(286, 22, 3, 5, '#88BD6A')
  R(289, 20, 3, 7, '#AFD882')
  R(292, 17, 4, 10, '#C6EC99')
  R(294, 19, 1, 2, '#16251D')
  // whiteboard (meeting)
  R(336, 6, 92, 36, '#6E4B2E')
  R(338, 8, 88, 31, '#F1E6C8')
  R(338, 8, 88, 1, '#fff8e2')
  R(346, 14, 14, 8, '#9BDCF6')
  R(376, 14, 14, 8, '#D7B9F5')
  R(406, 14, 14, 8, '#A2E4C5')
  R(360, 17, 16, 1, '#35576A')
  R(390, 17, 16, 1, '#35576A')
  R(346, 27, 30, 1, '#605134')
  R(346, 31, 22, 1, '#605134')
  R(390, 27, 24, 1, '#605134')
  R(390, 31, 30, 1, '#605134')
  R(350, 40, 60, 2, '#8A6240')
  // clock
  R(444, 12, 14, 14, '#0E1C15')
  R(445, 13, 12, 12, '#F1E6C8')
  R(451, 14, 1, 1, '#b9ad8c')
  R(451, 23, 1, 1, '#b9ad8c')
  R(446, 19, 1, 1, '#b9ad8c')
  R(455, 19, 1, 1, '#b9ad8c')
  plant(R, 462, 58)
  // wall shelf with books + pot
  R(94, 26, 26, 2, '#8A6240')
  R(94, 28, 26, 1, '#5d4027')
  const books = [['#9BDCF6', 95, 7], ['#F3D38C', 98, 9], ['#F2B89F', 101, 6], ['#D7B9F5', 104, 8], ['#A2E4C5', 107, 7]] as const
  for (const [c, x, h] of books) R(x, 26 - h, 2, h, c)
  R(112, 22, 6, 4, '#7A5232')
  R(113, 17, 1, 5, '#4E9460')
  R(115, 15, 2, 7, '#2F6B45')
  R(117, 18, 1, 4, '#4E9460')
  // cork board
  R(188, 11, 26, 22, '#6E4B2E')
  R(189, 12, 24, 20, '#B98A5A')
  R(191, 14, 6, 5, '#F3D38C')
  R(199, 14, 5, 6, '#F1E6C8')
  R(206, 15, 5, 4, '#A2E4C5')
  R(191, 22, 5, 6, '#F2B89F')
  R(198, 23, 7, 5, '#9BDCF6')
  R(207, 22, 4, 7, '#F1E6C8')
  for (const [x, y] of [[193, 14], [201, 14], [208, 15], [193, 22], [201, 23], [208, 22]]) R(x, y, 1, 1, '#B3312F')
  // server rack
  R(305, 14, 24, 40, '#0A1912')
  R(306, 15, 22, 37, '#1F2E27')
  for (let y = 17; y < 50; y += 6) {
    R(308, y, 18, 4, '#16251D')
    R(308, y, 18, 1, '#2B4C39')
  }
  // low cabinets along the wall
  R(10, 46, 28, 16, '#5d4027')
  R(11, 47, 26, 14, '#7A5232')
  R(11, 47, 26, 1, '#C89B6A')
  R(12, 50, 11, 10, '#6a462a')
  R(25, 50, 11, 10, '#6a462a')
  R(16, 54, 3, 1, '#C89B6A')
  R(29, 54, 3, 1, '#C89B6A')
  R(14, 40, 8, 6, '#F1E6C8')
  R(15, 42, 6, 1, '#8b7f62')
  R(26, 39, 3, 7, '#9BDCF6')
  R(29, 40, 3, 6, '#F3D38C')
  R(32, 38, 3, 8, '#D7B9F5')
  R(98, 48, 22, 14, '#5d4027')
  R(99, 49, 20, 12, '#8A6240')
  R(99, 49, 20, 1, '#E2BE8E')
  R(101, 53, 16, 1, '#5d4027')
  R(101, 57, 16, 1, '#5d4027')
  R(100, 40, 18, 8, '#D9D2C0')
  R(100, 40, 18, 2, '#F1E6C8')
  R(103, 44, 12, 2, '#1b2a22')
  R(104, 46, 10, 3, '#fff8e2')
  R(115, 42, 1, 1, '#ADED84')
  R(192, 44, 12, 18, '#D9D2C0')
  R(193, 45, 10, 6, '#F1E6C8')
  R(194, 34, 8, 10, '#9BDCF6')
  R(194, 34, 8, 2, '#cfe9f5')
  R(196, 53, 2, 2, '#35576A')
  R(199, 53, 2, 2, '#B3312F')
}

function paintWorkArea(R: Rect) {
  R(8, 66, 292, 140, '#98704a')
  R(8, 66, 292, 1, '#bd9464')
  R(8, 205, 292, 1, '#714f34')
  for (let y = 70; y < 204; y += 6) R(10, y, 288, 1, '#906840')
  for (let x = 18; x < 292; x += 16) {
    R(x, 68, 7, 1, '#b4865b')
    R(x, 202, 7, 1, '#845e40')
  }
  R(4, 66, 3, 140, '#694928')
  plant(R, 17, 217)
  plant(R, 293, 213)
}

function paintMeetingRoom(R: Rect) {
  rug(R, 319, 68, 150, 133, '#345f48')
  for (const s of STAFF) {
    const seat = SPOTS[s.id].meeting
    const x = seat.x - seat.dir
    const y = seat.y
    R(x - 16, y - 3, 32, 8, '#142e2366')
    R(x - 15, y - 5, 30, 9, '#1c422f')
    R(x - 14, y - 5, 28, 8, '#2a503b')
    R(x - 13, y - 5, 26, 1, '#598165')
  }
  R(376, 84, 38, 107, '#18261f66')
  R(375, 80, 38, 107, '#512f20')
  R(376, 81, 36, 101, '#ba8757')
  R(377, 82, 34, 1, '#efc287')
  R(376, 182, 36, 4, '#78492c')
  for (const x of [386, 398]) R(x, 83, 1, 98, '#925d353d')
  book(R, 383, 93, '#325648')
  cup(R, 401, 93)
  R(390, 121, 10, 17, '#794d2c')
  R(389, 120, 10, 17, '#edd9b6')
  for (let j = 0; j < 4; j++) R(391, 123 + j * 3, 5, 1, '#916744')
  R(381, 151, 9, 6, '#f5d578')
  R(385, 154, 8, 5, '#abd7cb')
  cup(R, 400, 163)
  book(R, 383, 170, '#935135')
}

function paintLounge(R: Rect) {
  rug(R, 10, 238, 191, 112, '#d7bf90')
  for (let x = 21; x < 196; x += 9) R(x, 246, 1, 95, '#c5ac7f')
  for (const s of STAFF) {
    const { x, y } = SPOTS[s.id].lounge
    R(x - 19, y - 5, 38, 13, '#725d43')
    R(x - 19, y - 6, 38, 12, '#254b3b')
    R(x - 18, y - 7, 36, 10, '#417457')
    R(x - 17, y - 7, 34, 2, '#608e69')
    R(x - 17, y + 3, 34, 2, s.dark)
  }
  for (const x of [64, 128]) {
    R(x, 293, 27, 10, '#50372b55')
    R(x, 291, 27, 10, '#69412e')
    R(x, 290, 27, 9, '#d09b64')
    R(x + 1, 290, 25, 1, '#ffdaa1')
  }
  book(R, 68, 290, '#834437')
  cup(R, 82, 292)
  cup(R, 132, 291)
  R(143, 291, 8, 6, '#ffdf8d')
  R(145, 292, 5, 1, '#bf965e')
  floorLamp(R, 21, 261)
  plant(R, 193, 301)
}

function paintReviewRoom(R: Rect) {
  for (let y = 236; y < 352; y += 10) {
    for (let x = 319; x < 470; x += 10) {
      R(x, y, Math.min(10, 470 - x), Math.min(10, 352 - y), (x + y) % 20 === 15 ? '#dfd2b0' : '#ecdfc3')
    }
  }
  R(318, 234, 153, 3, '#7f5839')
  R(318, 350, 153, 3, '#715036')
  R(318, 236, 2, 115, '#9a6947')
  R(469, 236, 2, 115, '#9a6947')
  shelf(R, 453, 246, 14)
  plant(R, 462, 347)
}

function paintOwnerOffice(R: Rect) {
  // 짙은 녹색 패널과 가로로 긴 창틀
  R(OWNER_WALL_X, 0, OFFICE_W - OWNER_WALL_X, 46, '#1b362a')
  R(OWNER_WALL_X, 46, OFFICE_W - OWNER_WALL_X, 8, '#795135')
  R(495, 3, 137, 42, '#1d3b2e')
  for (let x = 500; x < 632; x += 12) {
    R(x, 3, 1, 43, '#192f25')
    R(x + 1, 3, 1, 40, '#264838')
  }
  R(OWNER_WALL_X, 0, OFFICE_W - OWNER_WALL_X, 3, '#142a1f')
  R(495, 45, 137, 9, '#7e5434')
  R(OWNER_WINDOW.x - 2, 7, OWNER_WINDOW.w + 4, 32, '#10251d')
  R(OWNER_WINDOW.x - 3, 37, OWNER_WINDOW.w + 6, 3, '#a36d42')
  R(OWNER_WINDOW.x - 3, 37, OWNER_WINDOW.w + 6, 1, '#d2a16a')

  // 회사 문장과 황동 벽시계
  R(497, 13, 19, 22, '#563923')
  R(498, 14, 17, 20, '#d1a767')
  R(500, 16, 13, 16, '#153929')
  for (let i = 0; i < 3; i++) R(502 + 3 * i, 25 - i * 2, 3, 3, ['#77ae61', '#add877', '#d3ef99'][i])
  R(510, 20, 1, 2, '#F1CA73')
  R(607, 14, 14, 14, '#765337')
  R(608, 15, 12, 12, '#FFF1CC')
  shelf(R, 496, 47, 25)
  plant(R, 506, 47)
  shelf(R, 600, 47, 24)
  R(604, 42, 14, 5, '#642d29')
  R(605, 43, 13, 3, '#FFF1CC')
  R(606, 39, 15, 3, '#659c82')

  rug(R, 499, 91, 127, 101, '#244f43')
  R(507, 99, 111, 85, '#4b7660')
  R(508, 100, 109, 83, '#2b5546')
  for (let y = 106; y < 182; y += 6) R(509, y, 107, 1, '#28503f')
  for (let x = 520; x <= 609; x += 10) {
    R(x, 103, 3, 1, '#b08a50')
    R(x, 179, 3, 1, '#b08a50')
  }
  palm(R, 509, 186)
  R(524, 62, 73, 12, '#4c36245e')
  R(524, 60, 72, 12, '#54311f')
  R(525, 61, 70, 9, '#99693f')
  R(524, 59, 72, 3, '#dda669')
  for (let i = 0; i < 3; i++) {
    R(526 + 23 * i, 63, 22, 6, '#774831')
    R(535 + 23 * i, 64, 5, 1, '#F1CA73')
  }
  R(549, 44, 22, 16, '#4b3220')
  R(550, 45, 20, 14, '#F1CA73')
  R(551, 46, 18, 12, '#203b32')
  for (let i = 0; i < 3; i++) R(555 + 4 * i, 53 - 2 * i, 3, 3, ['#87b963', '#b5dc74', '#f6d583'][i])
  R(534, 55, 9, 4, '#253f34')
  R(535, 55, 7, 2, '#f3ddae')
  R(533, 52, 8, 3, '#ab5f37')
  plant(R, 587, 59)
  // 탁상시계와 협탁. 바늘은 벽시계와 같은 시각을 가리킨다.
  R(604, 162, 12, 14, '#583a28')
  R(605, 163, 10, 10, '#aa744b')
  R(602, 160, 16, 3, '#e0aa74')
  R(603, 149, 15, 10, '#262520')
  R(605, 146, 11, 14, '#262520')
  R(605, 144, 3, 2, '#edc477')
  R(613, 144, 3, 2, '#edc477')
  R(604, 150, 13, 8, '#cc8a3e')
  R(606, 147, 9, 12, '#edc477')
  R(605, 150, 11, 7, '#fff3ce')
  R(607, 148, 7, 11, '#fff3ce')
  for (const x of [605, 613]) R(x, 159, 3, 2, '#282821')
}

function paintGuestLounge(R: Rect) {
  rug(R, 499, 237, 126, 106, '#834a36')
  R(506, 244, 112, 92, '#cb9664')
  R(507, 245, 110, 90, '#904e39')
  for (let y = 249; y < 335; y += 8) {
    for (let x = 513; x < 617; x += 9) R(x, y, 2, 1, '#c07952')
  }
  loungeChair(R, 511, 275, 30, 0)
  loungeChair(R, 584, 275, 30, 1)
  teaTable(R, 548, 277, 29, '#d49b60')
  book(R, 551, 280, '#91452d')
  cup(R, 568, 281)
  R(539, 247, 48, 8, '#65452e')
  R(540, 245, 46, 8, '#a66f42')
  R(542, 244, 42, 6, '#533c29')
  for (let j = 0; j < 7; j++) {
    const xx = 544 + 6 * j
    const yy = 242 - (j * 3) % 5
    R(xx, yy, 5, 6, '#214631')
    R(xx + 1, yy - 1, 3, 5, j % 2 ? '#83b36b' : '#4d8953')
  }
  floorLamp(R, 609, 266)
  shelf(R, 495, 312, 23)
  plant(R, 505, 312)
  palm(R, 620, 342)
}
