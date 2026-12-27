export interface SkyFigure {
  name: string
  /** One star per item, in % of the sky */
  stars: [x: number, y: number][]
  links: [from: number, to: number][]
}

const chain = (n: number, closed = false) => Array.from({ length: closed ? n : n - 1 }, (_, i) => [i, (i + 1) % n] as [number, number])

const FIGURES: Record<number, SkyFigure> = {
  3: { name: 'Triangulum', stars: [[20, 70], [70, 14], [82, 58]], links: chain(3, true) },
  4: { name: 'Aries', stars: [[13, 74], [52, 22], [77, 34], [87, 66]], links: chain(4) },
  5: { name: 'Cassiopeia', stars: [[11, 22], [30, 74], [49, 36], [69, 84], [89, 12]], links: chain(5) },
  6: { name: 'Auriga', stars: [[52, 4], [27, 26], [31, 68], [53, 92], [73, 66], [70, 24]], links: chain(6, true) },
  7: { name: 'Big Dipper', stars: [[9, 12], [27, 16], [42, 34], [57, 46], [62, 86], [86, 80], [91, 36]], links: [...chain(7), [6, 3]] },
}

/** A known constellation with one star per item; other counts get a chain of their own */
export function figureFor(count: number): SkyFigure {
  return FIGURES[count] ?? {
    name: 'Your own figure',
    stars: Array.from({ length: count }, (_, i) => [count > 1 ? 9 + 82 * i / (count - 1) : 50, [30, 74, 16, 58, 86, 40][i % 6]!]),
    links: chain(Math.max(1, count)),
  }
}

/** Faint stars behind the figure, clear of the title and the same on server and client */
export const BACKDROP = Array.from({ length: 46 }, (_, i) => {
  const at = (n: number) => {
    const v = Math.sin((i + 1) * n) * 43758.5453
    return v - Math.floor(v)
  }
  return { x: +(at(12.9898) * 100).toFixed(2), y: +(24 + at(78.233) * 72).toFixed(2), r: +(0.55 + at(39.425) ** 3 * 0.75).toFixed(2), o: +(0.35 + at(26.651) * 0.65).toFixed(2) }
})
