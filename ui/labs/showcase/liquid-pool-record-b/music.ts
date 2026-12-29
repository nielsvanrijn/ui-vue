/** Notes as steps from A3; each row is one chord, held for a whole bar */
export type Score = number[][]

const RATE = 22_050
const BAR = 6

/** Renders slow chords to a WAV and returns its address: music for the demo that belongs to nobody */
export async function render(score: Score): Promise<string> {
  const seconds = score.length * BAR
  const ctx = new OfflineAudioContext(1, RATE * seconds, RATE)
  const out = new GainNode(ctx, { gain: 0.5 })
  const soft = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1100, Q: 0.3 })
  const echo = new DelayNode(ctx, { delayTime: 0.43 })
  const back = new GainNode(ctx, { gain: 0.38 })
  soft.connect(out).connect(ctx.destination)
  soft.connect(echo).connect(back).connect(echo)
  back.connect(out)

  score.forEach((chord, bar) => chord.forEach((step, i) => {
    const from = bar * BAR + i * 0.75
    const until = Math.min(seconds, from + BAR * 1.15)
    const level = new GainNode(ctx, { gain: 0 })
    level.gain.setValueAtTime(0, from)
    level.gain.linearRampToValueAtTime(0.16, from + 0.9)
    level.gain.linearRampToValueAtTime(0, until)
    level.connect(soft)
    for (const [type, detune] of [['sine', -3], ['triangle', 4]] as const) {
      const tone = new OscillatorNode(ctx, { type, detune, frequency: 220 * 2 ** (step / 12) })
      tone.connect(level)
      tone.start(from)
      tone.stop(until)
    }
  }))

  const data = (await ctx.startRendering()).getChannelData(0)
  const wav = new DataView(new ArrayBuffer(44 + data.length * 2))
  const text = (at: number, s: string) => [...s].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  wav.setUint32(4, 36 + data.length * 2, true)
  text(8, 'WAVEfmt ')
  wav.setUint32(16, 16, true)
  wav.setUint16(20, 1, true)
  wav.setUint16(22, 1, true)
  wav.setUint32(24, RATE, true)
  wav.setUint32(28, RATE * 2, true)
  wav.setUint16(32, 2, true)
  wav.setUint16(34, 16, true)
  text(36, 'data')
  wav.setUint32(40, data.length * 2, true)
  data.forEach((v, i) => wav.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32_767, true))
  return URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))
}

export const lengthOf = (score: Score) => score.length * BAR
