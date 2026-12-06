import type { SVGProps } from 'react'

/** Line icons from brand/Icons: 24 px grid, 1.6 px stroke, round ends, same colour as the text. */
const paths = {
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  cal: <><rect x="3" y="5" width="18" height="16" rx="1" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  home: <><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /></>,
  list: <path d="M4 6h16M4 12h16M4 18h16" />,
  inbox: <><path d="M3 13l3-8h12l3 8v6H3z" /><path d="M3 13h5l1 3h6l1-3h5" /></>,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  check: <path d="M5 12l5 5 9-10" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  alert: <><path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18v.5" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="1" /><path d="M8 11V7a4 4 0 018 0v4" /></>,
  flag: <path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2 20c1-3.5 3.8-5.5 7-5.5s6 2 7 5.5" /><path d="M16 4.5a3.5 3.5 0 010 7M18 14.5c2 .8 3.4 2.6 4 5.5" /></>,
  scale: <path d="M12 3v18M5 7h14M5 7l-3 7h6zM19 7l-3 7h6zM8 21h8" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  chevL: <path d="M15 5l-7 7 7 7" />,
  chevR: <path d="M9 5l7 7-7 7" />,
  chevD: <path d="M5 9l7 7 7-7" />,
  chevU: <path d="M5 15l7-7 7 7" />,
  upload: <path d="M12 16V4M6 10l6-6 6 6M4 20h16" />,
  map: <><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z" /><path d="M9 4v14M15 6v14" /></>,
  filter: <path d="M3 5h18M6 12h12M10 19h4" />,
  wifi: <><path d="M2 9a15 15 0 0120 0M5 13a10 10 0 0114 0M8.5 16.5a5 5 0 017 0" /><circle cx="12" cy="20" r="1" /></>,
  car: <><path d="M3 16v-4l2-5h14l2 5v4H3z" /><circle cx="7" cy="16" r="2" /><circle cx="17" cy="16" r="2" /></>,
  pool: <path d="M2 18c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0M7 15V5a2 2 0 014 0M15 15V5a2 2 0 014 0M7 9h8" />,
  kitchen: <path d="M5 3v8a2 2 0 002 2v8M9 3v8a2 2 0 01-2 2M17 3c-2 0-3 3-3 7h3v11" />,
  ac: <path d="M12 2v20M4.9 7l14.2 10M19.1 7L4.9 17" />,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  logout: <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11" />,
  doc: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" /></>,
  money: <><rect x="2" y="6" width="20" height="12" rx="1" /><circle cx="12" cy="12" r="3" /></>,
  wifiOff: <path d="M3 3l18 18M8.5 16.5a5 5 0 017 0M5 13a10 10 0 015-2.7M2 9a15 15 0 015.5-3.4M14.5 10.4A10 10 0 0119 13M16.5 6A15 15 0 0122 9" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  share: <><path d="M12 15V3M7 8l5-5 5 5" /><path d="M5 12v8h14v-8" /></>,
  grid: <><rect x="4" y="4" width="7" height="7" rx="0.5" /><rect x="13" y="4" width="7" height="7" rx="0.5" /><rect x="4" y="13" width="7" height="7" rx="0.5" /><rect x="13" y="13" width="7" height="7" rx="0.5" /></>,
  desk: <path d="M3 8h18M5 8v12M19 8v12M5 13h6M14 4h5v4" />,
  drag: <path d="M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01" />,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13 7l4 4" /></>,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  refresh: <><path d="M20 11a8 8 0 00-14.3-4.9L4 8" /><path d="M4 4v4h4M4 13a8 8 0 0014.3 4.9L20 16" /><path d="M20 20v-4h-4" /></>,
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z" />,
  mail: <><rect x="3" y="5" width="18" height="14" rx="1" /><path d="M3 7l9 6 9-6" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M17 6l3 3M15 8l2 2" /></>,
  pet: <><circle cx="6" cy="10" r="2" /><circle cx="10" cy="6" r="2" /><circle cx="14" cy="6" r="2" /><circle cx="18" cy="10" r="2" /><path d="M8 17c0-3 2-5 4-5s4 2 4 5a2 2 0 01-2 2h-4a2 2 0 01-2-2z" /></>,
  leaf: <path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15M5 19l7-7" />,
  shield: <><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>,
  external: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v6H4V6h6" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  dot: <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />,
  receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></>,
  bed: <><path d="M3 18V7M3 13h18v5M21 18v-5a3 3 0 00-3-3h-7v3" /><circle cx="7" cy="10.5" r="1.5" /></>,
  bath: <><path d="M4 12h16v3a4 4 0 01-4 4H8a4 4 0 01-4-4z" /><path d="M6 12V6a2 2 0 014 0M7 19l-1 2M17 19l1 2" /></>,
  view: <><path d="M3 18l6-8 4 5 3-3 5 6z" /><circle cx="16" cy="7" r="2" /></>,
  fire: <path d="M12 21c-4 0-6-3-6-6 0-4 3-5 4-9 2 2 2 4 2 5 1-1 2-2 2-4 2 2 4 5 4 8 0 3-2 6-6 6z" />,
  coffee: <><path d="M4 9h13v5a5 5 0 01-5 5H9a5 5 0 01-5-5z" /><path d="M17 11h1.5a2.5 2.5 0 010 5H17M8 3v3M12 3v3" /></>,
  waves: <path d="M2 8c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0M2 13c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0M2 18c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0" />,
  sparkle: <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6" />,
} as const

export type IconName = keyof typeof paths

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName
  size?: number
  /** Give a label only when the icon is alone (close, back, next, zoom). */
  label?: string
  strokeWidth?: number
}

export function Icon({ name, size = 18, label, strokeWidth = 1.6, className, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
      focusable="false"
      className={['shrink-0', className].filter(Boolean).join(' ')}
      {...rest}
    >
      {paths[name]}
    </svg>
  )
}

/** Pick an icon for an amenity label. */
export function amenityIcon(label: string): IconName {
  const l = label.toLowerCase()
  if (l.includes('wi-fi') || l.includes('wifi')) return 'wifi'
  if (l.includes('pool')) return 'pool'
  if (l.includes('kitchen') || l.includes('cook') || l.includes('meal') || l.includes('breakfast')) return 'kitchen'
  if (l.includes('air con') || l.includes('heater')) return 'ac'
  if (l.includes('parking') || l.includes('car')) return 'car'
  if (l.includes('desk') || l.includes('work')) return 'desk'
  if (l.includes('view') || l.includes('terrace') || l.includes('balcony')) return 'view'
  if (l.includes('fire') || l.includes('stove')) return 'fire'
  if (l.includes('coffee') || l.includes('tea')) return 'coffee'
  if (l.includes('beach') || l.includes('sea') || l.includes('river') || l.includes('lake') || l.includes('backwater')) return 'waves'
  if (l.includes('garden') || l.includes('estate') || l.includes('courtyard')) return 'leaf'
  if (l.includes('first aid') || l.includes('extinguisher') || l.includes('guard')) return 'shield'
  if (l.includes('hot water') || l.includes('shower') || l.includes('bath')) return 'bath'
  if (l.includes('pet')) return 'pet'
  return 'check'
}
