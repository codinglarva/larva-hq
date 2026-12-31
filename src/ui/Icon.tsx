const paths = {
  volume: 'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  mute: 'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
  music: 'M9 17V6l11-2v11 M9 10l11-2 M9 17a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0m11-2a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0',
  check: 'M5 12l4 5L20 6',
  down: 'M6 9l6 6 6-6',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  calendar: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
  reset: 'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  clock: 'M12 3a9 9 0 1 1-.01 0M12 7v5l3 2',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  timeline: 'M4 4v16h16M9 16v-3m5 3V7m5 9V3',
  arrowRight: 'M4 12h16M14 6l6 6-6 6',
  search: 'M10 3a7 7 0 1 1-.01 0M15 15l6 6',
  user: 'M12 3a4 4 0 1 1-.01 0M4 21v-2a6 6 0 0 1 6-5h4a6 6 0 0 1 6 5v2',
  book: 'M12 6Q6 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  screen: 'M3 4h18v13H3zM8 21h8M12 17v4M7 9l2 2-2 2M12 13h4',
  crown: 'M3 6l4 4 5-6 5 6 4-4-2 11H5L3 6zm3 14h12',
  branch: 'M6 3v12a3 3 0 1 0 .01 0M6 15c8 0 12-2 12-6m0-6a3 3 0 1 0 .01 0',
  office: 'M3 21h18M5 21V4h10v17M15 9h4v12M9 8h2M9 12h2M9 16h2',
  projects: 'M3 6a1.5 1.5 0 0 1 1.5-1.5H10L12.5 7h7A1.5 1.5 0 0 1 21 8.5V18a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18zM3 10h18',
  log: 'M6 3.5h12A1.5 1.5 0 0 1 19.5 5v14a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5ZM8 3.5v17M11.5 8H16M11.5 12H15',
  activity: 'M2 12h5l3.5-8 4 16 3.5-8h4',
  staff: 'M2.5 20v-1.5c0-3.5 2.5-5 6.5-5s6.5 1.5 6.5 5V20M16 4a3.5 3.5 0 0 1 0 6.5M18 14c2.4.6 3.5 2.1 3.5 4.5V20',
  arrow: 'M8.5 5.5 15 12l-6.5 6.5',
  expand: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  reduce: 'M9 4v5H4M15 4v5h5M20 15h-5v5M9 20v-5H4',
  close: 'm6 6 12 12M18 6 6 18',
}

export type IconName = keyof typeof paths

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round">
      <path d={paths[name]} />
      {name === 'staff' && <circle cx="9" cy="7" r="3.5" />}
    </svg>
  )
}

export function SkyIcon({ night }: { night: boolean }) {
  return (
    <svg aria-hidden="true" width="21" height="21" viewBox="0 0 20 20" shapeRendering="crispEdges">
      {night ? (
        <>
          <path fill="#f9d89a" d="M7 2h4v2H9v5h2v2h2v2h5v2h-2v2h-3v1H7v-1H5v-2H3v-2H2V7h1V5h2V3h2z" />
          <path fill="#90c3f2" d="M15 2h1v2h2v1h-2v2h-1V5h-2V4h2z" />
        </>
      ) : (
        <>
          <path fill="#ffc96d" d="M9 0h2v3H9zM9 17h2v3H9zM0 9h3v2H0zM17 9h3v2h-3zM3 3h2v2H3zM15 3h2v2h-2zM3 15h2v2H3zM15 15h2v2h-2zM7 5h6v2h2v6h-2v2H7v-2H5V7h2z" />
          <path fill="#ffe998" d="M7 7h6v6H7z" />
        </>
      )}
    </svg>
  )
}
