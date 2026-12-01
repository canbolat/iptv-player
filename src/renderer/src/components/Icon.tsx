import type { ReactElement } from 'react'

/** Satır içi SVG simge seti (emoji yerine: her sistemde aynı ve tema rengine uyumlu). */
const F = { fill: 'currentColor', stroke: 'none' } as const

const ICONS = {
  tv: <><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M8 2.5l4 3.5 4-3.5" /></>,
  calendar: <><rect x="3" y="4.5" width="18" height="16.5" rx="2.5" /><path d="M3 10h18M8 2.5v4M16 2.5v4" /></>,
  film: <><rect x="3" y="3" width="18" height="18" rx="2.5" /><path d="M7.5 3v18M16.5 3v18M3 8h4.5M3 12h4.5M3 16h4.5M16.5 8H21M16.5 12H21M16.5 16H21" /></>,
  layers: <><path d="M12 3l9 5-9 5-9-5 9-5z" /><path d="M3 12.5l9 5 9-5M3 16.5l9 5 9-5" /></>,
  play: <path d="M7 4.5v15a1 1 0 001.5.86l12.5-7.5a1 1 0 000-1.72L8.5 3.64A1 1 0 007 4.5z" {...F} />,
  pause: <><rect x="6" y="4" width="4" height="16" rx="1.2" {...F} /><rect x="14" y="4" width="4" height="16" rx="1.2" {...F} /></>,
  volume: <><path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4z" {...F} /><path d="M16.5 9a4.5 4.5 0 010 6M19 6.5a8 8 0 010 11" /></>,
  volumeOff: <><path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4z" {...F} /><path d="M17 9.5l5 5M22 9.5l-5 5" /></>,
  fullscreen: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  pip: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><rect x="12" y="11" width="7" height="5" rx="1.2" {...F} /></>,
  record: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" {...F} /></>,
  stop: <rect x="6" y="6" width="12" height="12" rx="2.5" {...F} />,
  download: <path d="M12 3.5v12M7 11l5 5 5-5M4.5 20.5h15" />,
  history: <><path d="M3.5 12a8.5 8.5 0 108.5-8.5A8.5 8.5 0 005.8 6.3L3.5 9" /><path d="M3.5 4v5h5M12 7.5V12l3 2" /></>,
  sliders: <><path d="M4 6h9M19 6h1M4 12h3M13 12h7M4 18h11M21 18h-1" /><circle cx="16" cy="6" r="2.2" /><circle cx="10" cy="12" r="2.2" /><circle cx="18" cy="18" r="2.2" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20.5 20.5L16 16" /></>,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  chevronsLeft: <path d="M11 6l-6 6 6 6M19 6l-6 6 6 6" />,
  chevronsRight: <path d="M13 6l6 6-6 6M5 6l6 6-6 6" />,
  chevronsUpDown: <path d="M8 9l4-4 4 4M8 15l4 4 4-4" />,
  chevronRight: <path d="M9 5l7 7-7 7" />,
  star: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8L12 3.5z" />,
  starFill: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8L12 3.5z" {...F} />,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2.5" /><path d="M8 11V8a4 4 0 018 0v3" /></>,
  unlock: <><rect x="5" y="11" width="14" height="10" rx="2.5" /><path d="M8 11V8a4 4 0 017.4-2" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.5v.01" /></>,
  activity: <path d="M3 12h4l3 8 4-16 3 8h4" />,
  shieldCheck: <><path d="M12 3l8 3v6c0 4.8-3.4 8-8 9-4.6-1-8-4.2-8-9V6l8-3z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>,
  folder: <path d="M3 7.5A2.5 2.5 0 015.5 5H9l2 2.2h7.5A2.5 2.5 0 0121 9.7V17.5A2.5 2.5 0 0118.5 20h-13A2.5 2.5 0 013 17.5V7.5z" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  plus: <path d="M12 5v14M5 12h14" />,
  pencil: <path d="M4 20l4-1L19.5 7.5l-3-3L5 16l-1 4zM14.5 6.5l3 3" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" /></>,
  moon: <path d="M20.5 14.5A8.5 8.5 0 019.5 3.5a8.5 8.5 0 1011 11z" />,
  monitor: <><rect x="3" y="4" width="18" height="13" rx="2.5" /><path d="M8 21h8M12 17v4" /></>,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6.5A2.5 2.5 0 017.5 4H16" /></>,
  external: <path d="M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 01-1.5 1.5h-11A1.5 1.5 0 014 18.5v-11A1.5 1.5 0 015.5 6H10" />,
  rewind: <path d="M11 6l-7 6 7 6V6zM20 6l-7 6 7 6V6z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0116 0" /></>,
  captions: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M7 11h3M7 15h3M13 11h4M13 15h4" /></>,
  audio: <><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></>,
  gauge: <><path d="M4 18a9 9 0 1116 0" /><path d="M12 13l4-4" /></>,
  check: <path d="M5 12.5l5 5L20 7" />,
  alert: <><path d="M12 3.5l9.5 16.5h-19L12 3.5z" /><path d="M12 10v4.5M12 17.5v.01" /></>,
  refresh: <path d="M20 11a8 8 0 00-14.3-3.6L4 9M4 4v5h5M4 13a8 8 0 0014.3 3.6L20 15M20 20v-5h-5" />,
  command: <path d="M9 9h6v6H9zM9 9V6.5A2.5 2.5 0 106.5 9H9zM15 9V6.5A2.5 2.5 0 1117.5 9H15zM9 15v2.5A2.5 2.5 0 116.5 15H9zM15 15v2.5a2.5 2.5 0 102.5-2.5H15z" />,
  satellite: <><circle cx="12" cy="12" r="2.5" /><path d="M7.8 7.8a6 6 0 000 8.4M16.2 7.8a6 6 0 010 8.4M4.9 4.9a10 10 0 000 14.2M19.1 4.9a10 10 0 010 14.2" /></>,
  inbox: <><path d="M3 13l2.5-8h13L21 13v5.5A1.5 1.5 0 0119.5 20h-15A1.5 1.5 0 013 18.5V13z" /><path d="M3 13h5l1.5 2.5h5L16 13h5" /></>
} satisfies Record<string, ReactElement>

export type IconName = keyof typeof ICONS

export default function Icon({ name, size = 18, className = '' }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden="true">
      {ICONS[name]}
    </svg>
  )
}
