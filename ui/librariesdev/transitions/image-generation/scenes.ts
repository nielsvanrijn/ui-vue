// The demo's pictures: landscapes drawn as SVG, each in a few versions
const W = 960
const H = 720

const svg = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`)}`

const gradient = (id: string, stops: string[]) =>
  `<linearGradient id="${id}" x2="0" y2="1">${stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`

/** A smooth skyline at height `y`, filled down to `floor` */
function ridge(y: number, height: number, seed: number, fill: string, floor = H, rough = 1) {
  const at = (x: number) => {
    const t = x / W * 6.28
    return y - height * (0.5 * Math.sin(t * 0.8 + seed) + 0.3 * Math.sin(t * 1.9 + seed * 2.3) + rough * (0.14 * Math.sin(t * 4.3 + seed * 4.1) + 0.07 * Math.sin(t * 9.7 + seed * 7.7)))
  }
  const line = Array.from({ length: 81 }, (_, i) => `${i * 12} ${at(i * 12).toFixed(1)}`).join('L')
  return `<path d="M0 ${floor}L${line}L${W} ${floor}z" fill="${fill}"/>`
}

function lake(seed: number, sky: string[], hills: [string, string, string], sun: string, sunX: number) {
  const shore = 430
  const land = ridge(330, 90, seed, hills[0], shore) + ridge(372, 62, seed + 2, hills[1], shore) + ridge(412, 34, seed + 4, hills[2], shore)
  const glints = Array.from({ length: 11 }, (_, i) => `<rect x="${sunX - 70 + (i * 37) % 46 - i * 3}" y="${shore + 14 + i * i * 2}" width="${96 + (i * 53) % 60 + i * 5}" height="${2 + i * 0.35}" rx="2" fill="${sun}" opacity="${0.6 - i * 0.045}"/>`).join('')
  const boat = `<g transform="translate(${W - sunX - 40} 560)"><path d="M-52 0h104l-16 17h-70z" fill="${hills[2]}"/><path d="M-6-17a6 6 0 1 1 12 0l5 17h-22z" fill="${hills[2]}"/><path d="M8-10l46 24" stroke="${hills[2]}" stroke-width="3"/><path d="M-44 20h84l-22 9h-44z" fill="${hills[2]}" opacity=".3"/></g>`
  return svg(`<defs>${gradient('s', sky)}</defs><rect width="${W}" height="${shore}" fill="url(#s)"/><circle cx="${sunX}" cy="250" r="44" fill="${sun}"/>${land}
<g transform="matrix(1 0 0 -1 0 ${shore * 2})"><rect y="${shore * 2 - H}" width="${W}" height="${H - shore}" fill="url(#s)"/><g opacity=".45">${land}</g></g>${glints}${boat}`)
}

function dunes(seed: number, sky: string[], sand: [string, string, string, string]) {
  const birds = [[600, 150], [640, 172], [562, 184]].map(([x, y]) => `<path d="M${x} ${y}q9-10 16 0q7-10 16 0" fill="none" stroke="${sand[3]}" stroke-width="3" stroke-linecap="round"/>`).join('')
  return svg(`<defs>${gradient('s', sky)}${gradient('a', [sand[0], sand[1]])}${gradient('b', [sand[1], sand[2]])}${gradient('c', [sand[2], sand[3]])}</defs><rect width="${W}" height="${H}" fill="url(#s)"/>
${birds}${ridge(390, 60, seed, 'url(#a)', H, 0)}${ridge(470, 90, seed + 1.6, 'url(#b)', H, 0)}${ridge(600, 100, seed + 3.4, 'url(#c)', H, 0)}`)
}

function crossing(seed: number, sky: string[], sea: [string, string, string], light: string) {
  const stars = Array.from({ length: 70 }, (_, i) => `<circle cx="${(i * 137.5 + seed * 90) % W}" cy="${(i * i * 7.3 + seed * 40) % 380}" r="${0.8 + (i % 4) * 0.5}" fill="${light}" opacity="${0.35 + (i % 5) * 0.13}"/>`).join('')
  const ship = `<g transform="translate(${360 + seed * 70} 470)"><path d="M-6-190V0h-104q58-74 104-190z" fill="${light}"/><path d="M6-160V0h72q-14-86-72-160z" fill="${light}" opacity=".78"/><path d="M-124 12h232q-16 44-52 44h-132q-34 0-48-44z" fill="${sea[2]}"/><circle cx="88" cy="4" r="6" fill="#ffc766"/></g>`
  return svg(`<defs>${gradient('s', sky)}</defs><rect width="${W}" height="${H}" fill="url(#s)"/>${stars}<circle cx="${720 - seed * 40}" cy="150" r="52" fill="${light}"/>
${ridge(470, 12, seed, sea[0])}${ship}${ridge(535, 16, seed + 2, sea[1], H, 2)}${ridge(620, 20, seed + 4, sea[2], H, 2)}`)
}

export interface Subject { name: string, prompt: string, images: string[] }

export const SUBJECTS: Subject[] = [
  {
    name: 'Lake',
    prompt: 'A still lake before breakfast, one rower far out',
    images: [
      lake(1, ['#5d7fa8', '#e9b7a0', '#ffe3bd'], ['#8c8fae', '#5c6788', '#2c3a55'], '#fff1cf', 610),
      lake(3.4, ['#2f5d73', '#8fc1b5', '#f3e9c6'], ['#6ea39c', '#3c7471', '#17434a'], '#fffbe6', 330),
      lake(5.2, ['#43345e', '#c8627a', '#ffb884'], ['#9b5a7d', '#653f69', '#2f2346'], '#ffe2b0', 660),
    ],
  },
  {
    name: 'Dunes',
    prompt: 'Dunes in long light, no footprints',
    images: [
      dunes(0.6, ['#8fb7cf', '#f6e3c8'], ['#f0c48e', '#dd9c62', '#b56a43', '#6e3a30']),
      dunes(2.8, ['#f2b391', '#fbe6cf'], ['#e79a78', '#c96c5b', '#8f4350', '#4b2740']),
      dunes(4.4, ['#c9d3d6', '#f4efe4'], ['#e6dcc6', '#cbb896', '#a08a6c', '#5f5244']),
    ],
  },
  {
    name: 'Crossing',
    prompt: 'A small sailing boat at night, lamp lit',
    images: [
      crossing(0, ['#0b1530', '#24406e', '#5d86a8'], ['#2b507a', '#1b3759', '#0c1c33'], '#f4f0de'),
      crossing(1, ['#131229', '#3f3465', '#a0688a'], ['#53426f', '#352c52', '#17142b'], '#fbe9e0'),
      crossing(2, ['#071f24', '#17505a', '#6fa79a'], ['#256069', '#15424b', '#082228'], '#eef6e6'),
    ],
  },
]
