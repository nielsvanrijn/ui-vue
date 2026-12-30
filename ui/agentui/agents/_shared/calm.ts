/** Keeps a spoken text for a second while only its numbers run on; a new `state` shows at once */
export function calmTexts(ms = 1000) {
  const kept = new Map<string, { text: string, state: unknown, at: number }>()
  return (id: string, state: unknown, make: () => string) => {
    const now = Date.now()
    const old = kept.get(id)
    if (old && old.state === state && now - old.at < ms) return old.text
    const text = make()
    kept.set(id, { text, state, at: now })
    return text
  }
}
