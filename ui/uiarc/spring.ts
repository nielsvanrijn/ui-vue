/** Stiffness of a critically damped spring that looks settled after `seconds`, as Motion's `visualDuration` with no bounce */
export const stiffnessFor = (seconds: number) => ((2 * Math.PI) / (seconds * 1.2)) ** 2

/** Moves a value and its speed `dt` ms towards `to` on a critically damped spring. Keeps its speed when the goal changes */
export function pull(from: number, speed: number, to: number, stiffness: number, dt: number): [value: number, speed: number] {
  const damping = 2 * Math.sqrt(stiffness)
  for (let left = dt / 1000; left > 0; left -= 1 / 120) {
    const h = Math.min(left, 1 / 120)
    speed += ((to - from) * stiffness - speed * damping) * h
    from += speed * h
  }
  return [from, speed]
}
