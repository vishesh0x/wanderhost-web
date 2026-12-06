/**
 * Draws the sample "photos" for the demo stays as flat SVG illustrations.
 * No stock photos: every image is made here, so there is no licence issue
 * and no real place is shown as bookable.
 *
 * Usage: node scripts/art/generate.mjs   → public/images/stays/<stay>/<n>.svg
 * The scene comes from keywords in the photo caption.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const W = 1200
const H = 900

/* ---------------- small helpers ---------------- */

function rng(seedStr) {
  let h = 2166136261
  for (const c of seedStr) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h += 0x6d2b79f5
    let t = h
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)]
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`
const circle = (cx, cy, rr, fill, extra = '') => `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="${fill}" ${extra}/>`
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`

/** Warm palettes. Each stay gets one, so its photos look like one place. */
const PALETTES = [
  { wall: '#F3E6D3', wall2: '#E8D3B5', accent: '#C8553D', accent2: '#2F6F73', wood: '#8A5A3B', sky: '#F6C98B', sky2: '#FBE6C4', sea: '#3E8E95', green: '#5E8C61', dark: '#1C2541' },
  { wall: '#EFE7DA', wall2: '#DCCDB4', accent: '#2E5E8C', accent2: '#E0A43A', wood: '#7A4E2D', sky: '#A9D3E6', sky2: '#E3F1F5', sea: '#2E7FA3', green: '#4F7F52', dark: '#1C2541' },
  { wall: '#F5E9E2', wall2: '#E6CFC2', accent: '#B23A48', accent2: '#3B7A57', wood: '#93603F', sky: '#F4B6A0', sky2: '#FCE3D6', sea: '#4C8C9A', green: '#6A8F4E', dark: '#2A2238' },
  { wall: '#EEF0E6', wall2: '#D8DDC6', accent: '#D9822B', accent2: '#3D5A80', wood: '#6F4E37', sky: '#BFD8D2', sky2: '#EAF3EF', sea: '#3A7D7C', green: '#557A46', dark: '#1F2A36' },
  { wall: '#F6EBDD', wall2: '#EAD5B8', accent: '#1F7A8C', accent2: '#E07A5F', wood: '#8C5E34', sky: '#F2C57C', sky2: '#FDEBC8', sea: '#2B7A8C', green: '#6B8E23', dark: '#22223B' },
]

function svg(body, defs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>`
}

function skyGrad(id, top, bottom) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`
}

function hills(r, color, base, amp, count = 4) {
  let d = `M0 ${H} L0 ${base}`
  const step = W / count
  for (let i = 0; i <= count; i++) {
    const x = i * step
    const y = base - amp * (0.4 + r() * 0.6)
    d += ` Q ${x - step / 2} ${y - amp * 0.3} ${x} ${y}`
  }
  d += ` L${W} ${H} Z`
  return path(d, color)
}

function palm(x, y, s, trunk, leaf) {
  const fronds = [-70, -35, -5, 25, 60, 150, 200]
    .map((a) => {
      const rad = (a * Math.PI) / 180
      const ex = x + Math.cos(rad) * 120 * s
      const ey = y - 230 * s + Math.sin(rad) * 60 * s
      return path(`M${x} ${y - 230 * s} Q ${(x + ex) / 2} ${y - 300 * s} ${ex} ${ey} Q ${(x + ex) / 2} ${y - 250 * s} ${x} ${y - 230 * s}Z`, leaf)
    })
    .join('')
  return path(`M${x - 6 * s} ${y} Q ${x - 20 * s} ${y - 120 * s} ${x} ${y - 230 * s} L ${x + 8 * s} ${y - 230 * s} Q ${x - 6 * s} ${y - 120 * s} ${x + 8 * s} ${y}Z`, trunk) + fronds
}

function pine(x, y, s, c) {
  return path(`M${x} ${y - 200 * s} L${x + 60 * s} ${y - 60 * s} L${x + 30 * s} ${y - 60 * s} L${x + 75 * s} ${y} L${x - 75 * s} ${y} L${x - 30 * s} ${y - 60 * s} L${x - 60 * s} ${y - 60 * s}Z`, c) + rect(x - 8 * s, y, 16 * s, 30 * s, '#5B3B26')
}

function plant(x, y, s, pot, leaf) {
  const leaves = [-50, -20, 10, 40, -80, 70]
    .map((a, i) => {
      const rad = ((a - 90) * Math.PI) / 180
      const len = (90 + (i % 3) * 25) * s
      const ex = x + Math.cos(rad) * len
      const ey = y - 60 * s + Math.sin(rad) * len
      return path(`M${x} ${y - 60 * s} Q ${(x + ex) / 2 - 20 * s} ${(y - 60 * s + ey) / 2} ${ex} ${ey} Q ${(x + ex) / 2 + 20 * s} ${(y - 60 * s + ey) / 2} ${x} ${y - 60 * s}Z`, leaf)
    })
    .join('')
  return leaves + path(`M${x - 40 * s} ${y - 60 * s} L${x + 40 * s} ${y - 60 * s} L${x + 30 * s} ${y} L${x - 30 * s} ${y}Z`, pot)
}

function windowFrame(x, y, w, h, frame, view, arch = false) {
  const top = arch ? `M${x} ${y + w / 2} A ${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2} L${x + w} ${y + h} L${x} ${y + h}Z` : null
  const clip = `wclip${Math.round(x)}${Math.round(y)}`
  const shape = arch ? path(top, 'none') : rect(x, y, w, h, 'none')
  return `<clipPath id="${clip}">${arch ? path(top, '#000') : rect(x, y, w, h, '#000')}</clipPath>
  <g clip-path="url(#${clip})">${view}</g>
  ${arch ? path(top, 'none', `stroke="${frame}" stroke-width="18"`) : rect(x, y, w, h, 'none', `stroke="${frame}" stroke-width="18"`)}
  ${rect(x + w / 2 - 5, y + (arch ? w / 2 : 0), 10, h - (arch ? w / 2 : 0), frame)}${shape}`
}

function lightRays(p) {
  return `<g opacity="0.18">${path(`M260 0 L520 0 L820 ${H} L360 ${H}Z`, '#FFFFFF')}</g>`
}

/* ---------------- scenes ---------------- */

const scenes = {
  pool(p, r) {
    const defs = skyGrad('s', p.sky, p.sky2) + `<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FD1D8"/><stop offset="1" stop-color="#2D8C9A"/></linearGradient>`
    return svg(
      rect(0, 0, W, H, 'url(#s)') +
        circle(930, 170, 70, '#FFF3D6', 'opacity="0.9"') +
        rect(120, 230, 760, 330, p.wall) + path('M90 240 L500 120 L910 240Z', p.accent) + rect(160, 330, 120, 230, p.accent2) +
        rect(330, 300, 160, 120, '#A9D3E6') + rect(560, 300, 160, 120, '#A9D3E6') + rect(560, 430, 160, 130, p.wood) +
        rect(0, 560, W, 340, p.wall2) + rect(140, 610, 760, 220, 'url(#w)', 'rx="8"') +
        `<g opacity="0.5" stroke="#FFFFFF" stroke-width="6" fill="none">${[650, 700, 750, 800].map((y) => `<path d="M170 ${y} q60 -20 120 0 t120 0 t120 0 t120 0 t120 0"/>`).join('')}</g>` +
        palm(1010, 840, 1.3, p.wood, p.green) + palm(70, 700, 0.9, p.wood, p.green) +
        rect(960, 760, 180, 26, p.accent, 'rx="6"') + rect(975, 786, 10, 40, p.wood) + rect(1115, 786, 10, 40, p.wood),
      defs,
    )
  },
  living(p, r) {
    const view = rect(0, 0, W, H, p.sky) + hills(r, p.green, 520, 120, 3)
    return svg(
      rect(0, 0, W, H, p.wall) + windowFrame(640, 120, 380, 430, p.wood, view, r() > 0.5) + lightRays(p) +
        rect(0, 680, W, 220, p.wall2) + rect(0, 680, W, 8, p.wood) +
        rect(120, 520, 520, 150, p.accent, 'rx="28"') + rect(100, 470, 80, 200, p.accent, 'rx="24"') + rect(580, 470, 80, 200, p.accent, 'rx="24"') +
        rect(170, 450, 140, 110, p.accent2, 'rx="20"') + rect(340, 460, 150, 100, p.sky2, 'rx="20"') +
        rect(250, 720, 300, 20, p.wood, 'rx="6"') + rect(270, 740, 12, 70, p.wood) + rect(518, 740, 12, 70, p.wood) +
        circle(400, 700, 22, p.accent2) + plant(1080, 680, 1.4, p.accent, p.green) +
        rect(890, 580, 12, 100, p.dark) + path('M850 580 L940 580 L915 520 L875 520Z', '#FFF3D6') +
        rect(160, 170, 300, 200, p.sky2, `stroke="${p.wood}" stroke-width="10"`) + path('M170 360 L250 250 L310 320 L360 270 L450 360Z', p.accent2) + circle(400, 220, 18, p.accent),
    )
  },
  bedroom(p, r) {
    const view = rect(0, 0, W, H, p.sky) + circle(160, 160, 50, '#FFF3D6') + hills(r, p.green, 360, 80, 3)
    return svg(
      rect(0, 0, W, H, p.wall) + windowFrame(820, 140, 260, 340, p.wood, view, true) + lightRays(p) +
        rect(0, 720, W, 180, p.wall2) +
        rect(180, 300, 520, 260, p.wood, 'rx="16"') + rect(150, 520, 580, 200, '#FFFFFF', 'rx="18"') + rect(150, 600, 580, 120, p.accent, 'rx="18"') +
        rect(220, 470, 180, 90, p.sky2, 'rx="26"') + rect(430, 470, 180, 90, p.sky2, 'rx="26"') + rect(150, 690, 580, 16, p.accent2) +
        rect(760, 600, 120, 120, p.wood, 'rx="6"') + rect(812, 520, 14, 80, p.dark) + path('M775 520 L865 520 L842 470 L798 470Z', '#FFF3D6') +
        plant(1080, 760, 1, p.accent2, p.green) + `<g fill="${p.accent2}" opacity="0.25">${Array.from({ length: 6 }, (_, i) => circle(260 + i * 70, 640, 10, p.wall)).join('')}</g>`,
    )
  },
  kitchen(p, r) {
    return svg(
      rect(0, 0, W, H, p.wall) +
        `<g opacity="0.55">${Array.from({ length: 12 }, (_, i) => Array.from({ length: 4 }, (_, j) => rect(i * 100, 380 + j * 60, 98, 58, (i + j) % 2 ? p.wall2 : '#FFFFFF'))).flat().join('')}</g>` +
        rect(0, 80, W, 190, p.accent2) + Array.from({ length: 5 }, (_, i) => rect(30 + i * 236, 100, 216, 150, p.accent2, `stroke="${p.wall}" stroke-width="6" rx="6"`)).join('') +
        rect(0, 620, W, 280, p.wood) + rect(0, 600, W, 30, p.wall2) + Array.from({ length: 5 }, (_, i) => rect(30 + i * 236, 650, 216, 220, p.wood, `stroke="${p.wall2}" stroke-width="5" rx="6"`)).join('') +
        rect(420, 540, 220, 60, p.dark, 'rx="8"') + circle(480, 540, 26, '#555') + circle(580, 540, 26, '#555') +
        path('M840 600 L840 470 Q840 440 870 440 L900 440', 'none', `stroke="${p.dark}" stroke-width="10"`) +
        circle(220, 560, 40, p.accent) + rect(180, 520, 80, 20, p.accent) + plant(1050, 600, 0.8, p.accent, p.green) +
        `<g stroke="${p.dark}" stroke-width="6">${[700, 760, 820].map((x) => `<line x1="${x}" y1="300" x2="${x}" y2="340"/>`).join('')}</g>` +
        circle(700, 360, 26, p.accent) + circle(760, 360, 22, p.accent2) + circle(820, 360, 24, p.wood),
    )
  },
  bathroom(p, r) {
    return svg(
      rect(0, 0, W, H, '#FFFFFF') +
        Array.from({ length: 12 }, (_, i) => Array.from({ length: 15 }, (_, j) => rect(i * 100 + 2, j * 60 + 2, 96, 56, j > 8 ? p.accent2 : p.wall, 'rx="3"'))).flat().join('') +
        rect(380, 150, 260, 320, '#DCEBEF', `stroke="${p.wood}" stroke-width="14" rx="130"`) + lightRays(p) +
        rect(320, 520, 380, 60, '#FFFFFF', 'rx="10"') + path('M360 580 L660 580 L630 700 L390 700Z', '#F1F1F1') + rect(500, 480, 16, 50, '#9AA3AE') +
        rect(820, 120, 260, 680, 'rgba(255,255,255,0.35)', `stroke="#B8C2CF" stroke-width="6"`) + circle(950, 180, 34, '#9AA3AE') +
        `<g stroke="#9AA3AE" stroke-width="4" opacity="0.7">${Array.from({ length: 9 }, (_, i) => `<line x1="${900 + i * 12}" y1="230" x2="${890 + i * 14}" y2="${330 + (i % 3) * 30}"/>`).join('')}</g>` +
        plant(180, 760, 1.1, p.accent, p.green) + rect(0, 800, W, 100, p.wall2),
    )
  },
  sea(p, r) {
    const defs = skyGrad('s', p.sky, p.sky2) + `<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sea}"/><stop offset="1" stop-color="#174E5A"/></linearGradient>`
    return svg(
      rect(0, 0, W, H, 'url(#s)') + circle(860, 330, 90, '#FFF3D6', 'opacity="0.95"') +
        rect(0, 420, W, 480, 'url(#sea)') + `<g stroke="#FFFFFF" stroke-width="4" opacity="0.35">${Array.from({ length: 8 }, (_, i) => `<line x1="${120 + i * 130}" y1="${470 + (i % 4) * 40}" x2="${200 + i * 130}" y2="${470 + (i % 4) * 40}"/>`).join('')}</g>` +
        rect(0, 640, W, 260, p.wall2) + rect(0, 600, W, 40, p.wood) + Array.from({ length: 13 }, (_, i) => rect(20 + i * 95, 640, 18, 160, p.wood)).join('') + rect(0, 790, W, 30, p.wood) +
        rect(840, 700, 200, 26, p.accent, 'rx="6"') + rect(860, 726, 10, 80, p.wood) + rect(1010, 726, 10, 80, p.wood) + plant(120, 880, 1.2, p.accent2, p.green),
      defs,
    )
  },
  beach(p, r) {
    const defs = skyGrad('s', p.sky, p.sky2)
    return svg(
      rect(0, 0, W, H, 'url(#s)') + circle(300, 250, 80, '#FFF3D6') +
        rect(0, 430, W, 160, p.sea) + path(`M0 560 Q 300 520 600 560 T 1200 550 L1200 900 L0 900Z`, '#EBD5A8') + path(`M0 590 Q 300 560 600 590 T 1200 580`, 'none', 'stroke="#FFFFFF" stroke-width="8" opacity="0.7"') +
        rect(640, 380, 340, 220, p.wood) + path('M600 390 L810 250 L1020 390Z', p.accent) + rect(760, 470, 90, 130, p.dark) + rect(680, 440, 60, 50, p.sky2) +
        Array.from({ length: 5 }, (_, i) => rect(660 + i * 75, 600, 14, 90, p.wood)).join('') + rect(620, 600, 400, 18, p.wood) +
        palm(1100, 700, 1.4, p.wood, p.green) + palm(140, 640, 1.1, p.wood, p.green) +
        path('M320 700 Q 380 690 440 720', 'none', `stroke="${p.accent2}" stroke-width="10"`) + rect(300, 700, 8, 80, p.wood) + rect(456, 720, 8, 70, p.wood),
      defs,
    )
  },
  lake(p, r) {
    const view = rect(0, 0, W, H, p.sky2) + rect(0, 450, W, 450, p.sea) +
      rect(80, 300, 300, 150, '#F3E6D3') + Array.from({ length: 5 }, (_, i) => path(`M${100 + i * 56} 330 a20 20 0 0 1 40 0 v40 h-40z`, p.accent)).join('') +
      circle(230, 280, 40, '#F3E6D3') + rect(500, 340, 260, 110, '#EFE0C8') + circle(630, 330, 32, '#EFE0C8') + hills(r, p.green, 330, 60, 3).replace(/fill="[^"]+"/, `fill="${p.green}" opacity="0.4"`)
    return svg(
      rect(0, 0, W, H, p.wall) + `<g opacity="0.6">${Array.from({ length: 10 }, (_, i) => circle(i * 130 + 40, 60, 22, p.accent))}</g>`.replace(/,/g, '') +
        windowFrame(270, 140, 660, 620, p.accent2, view, true) + lightRays(p) + rect(220, 740, 760, 40, p.wood, 'rx="6"') +
        plant(180, 900, 1.3, p.accent, p.green) + rect(780, 660, 160, 80, p.accent, 'rx="10"'),
    )
  },
  courtyard(p, r) {
    return svg(
      rect(0, 0, W, H, p.sky) + rect(0, 120, W, 780, p.wall) +
        Array.from({ length: 4 }, (_, i) => path(`M${80 + i * 280} 600 L${80 + i * 280} 330 A 110 110 0 0 1 ${300 + i * 280} 330 L ${300 + i * 280} 600Z`, p.wall2)).join('') +
        Array.from({ length: 4 }, (_, i) => path(`M${110 + i * 280} 600 L${110 + i * 280} 340 A 80 80 0 0 1 ${270 + i * 280} 340 L ${270 + i * 280} 600Z`, p.accent2, 'opacity="0.35"')).join('') +
        rect(0, 600, W, 300, p.wall2) + Array.from({ length: 12 }, (_, i) => Array.from({ length: 5 }, (_, j) => rect(i * 100, 600 + j * 60, 100, 60, (i + j) % 2 ? p.accent : p.wall2, 'opacity="0.55"'))).flat().join('') +
        circle(600, 330, 170, p.green) + circle(500, 380, 110, p.green) + circle(710, 390, 120, p.green) + rect(585, 450, 30, 200, p.wood) +
        `<g fill="#FFFFFF">${Array.from({ length: 14 }, () => circle(440 + r() * 320, 220 + r() * 220, 8)).join('')}</g>` +
        rect(380, 680, 440, 24, p.wood, 'rx="6"') + rect(400, 704, 12, 80, p.wood) + rect(788, 704, 12, 80, p.wood),
    )
  },
  mountain(p, r) {
    const defs = skyGrad('s', '#B7D3E6', '#EEF4F7')
    return svg(
      rect(0, 0, W, H, 'url(#s)') +
        path('M0 560 L240 260 L380 420 L560 180 L760 440 L920 300 L1200 560 L1200 900 L0 900Z', '#8FA3B8') +
        path('M500 250 L560 180 L620 255 L590 240 L560 260 L530 240Z', '#FFFFFF') + path('M190 320 L240 260 L290 320 L260 310 L240 330 L215 310Z', '#FFFFFF') + path('M880 350 L920 300 L960 350 L930 340Z', '#FFFFFF') +
        hills(r, '#5E7F64', 640, 90, 3) + Array.from({ length: 9 }, (_, i) => pine(60 + i * 140 + r() * 30, 760 + r() * 40, 0.8 + r() * 0.5, i % 2 ? '#2F5D46' : '#3E6B4F')).join('') +
        rect(430, 560, 300, 190, p.wood) + path('M400 570 L580 450 L760 570Z', p.accent) + rect(550, 640, 70, 110, p.dark) + rect(460, 600, 60, 50, '#FFE3A3') + rect(650, 600, 60, 50, '#FFE3A3') +
        rect(680, 470, 30, 70, '#5B3B26') + path('M690 450 q 20 -30 0 -60 q -20 -30 10 -60', 'none', 'stroke="#FFFFFF" stroke-width="10" opacity="0.6"'),
      defs,
    )
  },
  stove(p, r) {
    return svg(
      rect(0, 0, W, H, p.wood) + Array.from({ length: 13 }, (_, i) => rect(i * 95, 0, 90, H, i % 2 ? '#9A6A45' : '#8C5E3C')).join('') +
        rect(0, 720, W, 180, '#6F4A31') + rect(470, 380, 260, 300, p.dark, 'rx="14"') + rect(500, 450, 200, 170, '#2B2B2B', 'rx="10"') +
        path('M560 610 q -40 -60 20 -120 q 10 60 40 40 q 30 -40 10 -90 q 80 70 30 170z', '#F2A33A') + path('M590 610 q -10 -40 20 -70 q 20 40 20 70z', '#FFE08A') +
        rect(585, 120, 30, 260, p.dark) + rect(440, 680, 320, 24, '#555') +
        rect(120, 560, 240, 160, p.accent, 'rx="28"') + rect(130, 520, 90, 80, p.sky2, 'rx="18"') + rect(840, 600, 260, 120, p.accent2, 'rx="12"') +
        `<g fill="#6F4A31">${Array.from({ length: 6 }, (_, i) => rect(820, 640 + 0 * i, 0, 0, '#000')).join('')}</g>` +
        Array.from({ length: 5 }, (_, i) => circle(880 + i * 40, 700, 18, '#A0703F')).join(''),
    )
  },
  estate(p, r) {
    const defs = skyGrad('s', p.sky, p.sky2)
    return svg(
      rect(0, 0, W, H, 'url(#s)') + circle(980, 180, 60, '#FFF3D6') +
        hills(r, '#7FA36E', 420, 100, 3) + hills(r, '#5E8C61', 540, 100, 4) + hills(r, '#4F7F52', 680, 90, 3) +
        `<g stroke="#3E6B4F" stroke-width="10" fill="none" opacity="0.55" stroke-linecap="round">${Array.from({ length: 8 }, (_, i) => `<path d="M-20 ${580 + i * 45} Q 300 ${540 + i * 45} 600 ${585 + i * 45} T 1220 ${570 + i * 45}"/>`).join('')}</g>` +
        rect(360, 330, 360, 190, '#F3E6D3') + path('M330 340 L540 230 L750 340Z', p.accent) + rect(510, 410, 70, 110, p.wood) + rect(390, 380, 80, 60, '#A9D3E6') + rect(620, 380, 80, 60, '#A9D3E6') +
        rect(340, 500, 400, 20, p.wood) + pine(860, 500, 0.9, '#3E6B4F') + pine(240, 520, 0.8, '#3E6B4F'),
      defs,
    )
  },
  boat(p, r) {
    const defs = skyGrad('s', p.sky, p.sky2)
    return svg(
      rect(0, 0, W, H, 'url(#s)') + circle(240, 200, 60, '#FFF3D6') + rect(0, 470, W, 430, p.sea) +
        `<g stroke="#FFFFFF" stroke-width="4" opacity="0.3">${Array.from({ length: 10 }, (_, i) => `<line x1="${60 + i * 120}" y1="${560 + (i % 5) * 60}" x2="${140 + i * 120}" y2="${560 + (i % 5) * 60}"/>`).join('')}</g>` +
        palm(80, 500, 1.2, p.wood, p.green) + palm(1120, 490, 1.3, p.wood, p.green) + palm(980, 480, 0.9, p.wood, p.green) + rect(0, 470, W, 14, '#4F7F52') +
        path('M260 640 Q 600 720 940 640 L900 560 L300 560Z', p.wood) + path('M320 560 Q 600 400 880 560Z', '#D9B77E') +
        `<g stroke="${p.wood}" stroke-width="6" opacity="0.6">${Array.from({ length: 9 }, (_, i) => `<line x1="${360 + i * 60}" y1="${540 - Math.sin((i / 8) * Math.PI) * 120}" x2="${360 + i * 60}" y2="560"/>`).join('')}</g>` +
        path('M260 640 Q 600 720 940 640', 'none', 'stroke="#FFFFFF" stroke-width="6" opacity="0.4"'),
      defs,
    )
  },
  desert(p, r) {
    const defs = skyGrad('s', '#2A2650', '#E78F5C')
    return svg(
      rect(0, 0, W, H, 'url(#s)') + `<g fill="#FFFFFF">${Array.from({ length: 30 }, () => circle(r() * W, r() * 280, 1.5 + r() * 2)).join('')}</g>` +
        path('M0 560 Q 300 470 600 540 T 1200 520 L1200 900 L0 900Z', '#D98E4E') + path('M0 680 Q 400 600 800 680 T 1200 650 L1200 900 L0 900Z', '#C47A3E') +
        path('M380 640 L560 430 L740 640Z', '#F3E6D3') + path('M520 640 L560 520 L600 640Z', '#5B3B26') + path('M560 430 L560 400', 'none', 'stroke="#5B3B26" stroke-width="6"') +
        path('M860 760 q -30 -60 20 -110 q 10 50 40 30 q 20 -40 0 -80 q 70 60 30 160z', '#F2A33A') + rect(820, 760, 140, 14, '#5B3B26', 'rx="6"') +
        circle(900, 700, 160, '#F2A33A', 'opacity="0.12"'),
      defs,
    )
  },
  roof(p, r) {
    const defs = skyGrad('s', '#F4B6A0', '#FCE3D6')
    return svg(
      rect(0, 0, W, H, 'url(#s)') + circle(600, 470, 110, '#FFE3A3', 'opacity="0.9"') +
        Array.from({ length: 10 }, (_, i) => rect(i * 125, 380 + (i % 3) * 40, 120, 520, i % 2 ? '#E8D3B5' : '#EFE0C8')).join('') +
        circle(360, 380, 50, '#EFE0C8') + circle(860, 400, 40, '#EFE0C8') +
        rect(0, 640, W, 260, p.wall2) + Array.from({ length: 13 }, (_, i) => rect(i * 95, 600, 60, 50, p.accent, 'rx="4"')).join('') +
        rect(380, 720, 440, 24, p.wood, 'rx="6"') + rect(400, 744, 12, 70, p.wood) + rect(788, 744, 12, 70, p.wood) +
        `<g stroke="${p.accent2}" stroke-width="3">${Array.from({ length: 6 }, (_, i) => `<line x1="${100 + i * 200}" y1="300" x2="${200 + i * 200}" y2="330"/>`).join('')}</g>` +
        Array.from({ length: 6 }, (_, i) => path(`M${120 + i * 200} 306 l20 30 l20 -26z`, [p.accent, p.accent2, '#F2C14E'][i % 3])).join(''),
      defs,
    )
  },
  river(p, r) {
    const view = rect(0, 0, W, H, '#CFE3EA') + hills(r, '#7FA36E', 340, 120, 3) + hills(r, '#5E8C61', 420, 80, 4) + path('M0 520 Q 300 470 600 520 T 1200 500 L1200 900 L0 900Z', p.sea)
    return svg(
      rect(0, 0, W, H, p.wall) + windowFrame(120, 110, 960, 520, p.wood, view) + lightRays(p) +
        rect(0, 700, W, 200, p.wall2) + rect(80, 640, 600, 120, '#FFFFFF', 'rx="16"') + rect(80, 700, 600, 60, p.accent2, 'rx="12"') +
        rect(860, 640, 200, 16, p.wood) + rect(870, 656, 10, 100, p.wood) + rect(1040, 656, 10, 100, p.wood) + rect(900, 590, 60, 50, p.accent, 'rx="6"'),
    )
  },
  facade(p, r) {
    const defs = skyGrad('s', p.sky, p.sky2)
    return svg(
      rect(0, 0, W, H, 'url(#s)') + rect(120, 150, 960, 620, p.wall) + rect(120, 150, 960, 40, p.accent) +
        Array.from({ length: 3 }, (_, i) => rect(200 + i * 300, 250, 160, 200, p.accent2) + rect(190 + i * 300, 450, 180, 14, p.wood)).join('') +
        path('M520 770 L520 560 A 80 80 0 0 1 680 560 L 680 770Z', p.wood) + circle(660, 680, 8, '#F2C14E') +
        rect(0, 770, W, 130, '#CBBFA8') + plant(430, 770, 1, p.accent, p.green) + plant(770, 770, 1, p.accent, p.green) +
        circle(1100, 300, 130, p.green) + rect(1090, 380, 24, 390, p.wood) + `<g fill="${p.accent}">${Array.from({ length: 10 }, () => circle(1020 + r() * 160, 220 + r() * 160, 9)).join('')}</g>`,
      defs,
    )
  },
  dining(p, r) {
    return svg(
      rect(0, 0, W, H, p.wall) + rect(0, 660, W, 240, p.wall2) + windowFrame(820, 140, 280, 360, p.wood, rect(0, 0, W, H, p.sky) + hills(r, p.green, 360, 80, 3)) +
        rect(160, 520, 620, 30, p.wood, 'rx="8"') + rect(200, 550, 20, 180, p.wood) + rect(720, 550, 20, 180, p.wood) +
        Array.from({ length: 4 }, (_, i) => circle(250 + i * 150, 505, 34, '#FFFFFF') + circle(250 + i * 150, 505, 20, i % 2 ? p.accent : p.accent2)).join('') +
        path('M470 140 L470 260', 'none', `stroke="${p.dark}" stroke-width="6"`) + path('M410 300 L530 300 L500 260 L440 260Z', p.accent) + circle(470, 310, 20, '#FFE3A3', 'opacity="0.8"') +
        plant(100, 720, 1.2, p.accent, p.green),
    )
  },
}

/** Caption words → scene. The first match wins. */
const RULES = [
  [/pool|plunge/i, 'pool'],
  [/hammock/i, 'beach'],
  [/lunch|dining|breakfast/i, 'dining'],
  [/inside the tent/i, 'bedroom'],
  [/^deck$/i, 'sea'],
  [/houseboat|backwater|boat/i, 'boat'],
  [/tent|desert|camp|fire pit|dusk/i, 'desert'],
  [/stove|fireplace|wood stove/i, 'stove'],
  [/kitchen/i, 'kitchen'],
  [/bath|shower/i, 'bathroom'],
  [/bed|loft|suite/i, 'bedroom'],
  [/lake|haveli|painted/i, 'lake'],
  [/beach|hut|sand|sunset|hammock/i, 'beach'],
  [/sea|balcony/i, 'sea'],
  [/peak|cabin|pine|mountain|snow/i, 'mountain'],
  [/coffee|estate|tea|bungalow|trail|veranda in|cottage/i, 'estate'],
  [/river|ganga|studio/i, 'river'],
  [/roof|terrace|sunrise/i, 'roof'],
  [/courtyard|frangipani|tiled/i, 'courtyard'],
  [/door|gate|front|street/i, 'facade'],
  [/living|room|veranda|garden/i, 'living'],
]

export function sceneFor(caption) {
  return (RULES.find(([re]) => re.test(caption)) ?? [null, 'living'])[1]
}

export function drawPhoto(stayId, index, caption) {
  const r = rng(`${stayId}:${index}:${caption}`)
  const palette = PALETTES[[...stayId].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTES.length]
  return scenes[sceneFor(caption)](palette, r)
}

/* ---------------- run ---------------- */

if (import.meta.url === `file://${process.argv[1]}`) {
  const { createServer } = await import('vite')
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' })
  try {
    const { stays } = await vite.ssrLoadModule('/src/mocks/data/stays.ts')
    let n = 0
    for (const s of stays) {
      const dir = join('public', 'images', 'stays', s.id)
      await mkdir(dir, { recursive: true })
      for (const [i, ph] of s.photos.entries()) {
        await writeFile(join(dir, `${i + 1}.svg`), drawPhoto(s.id, i, ph.caption))
        n++
      }
    }
    console.log(`art: drew ${n} photos for ${stays.length} stays`)
  } finally {
    await vite.close()
  }
}
