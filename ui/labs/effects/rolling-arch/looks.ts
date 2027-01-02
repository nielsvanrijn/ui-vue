export type Arch = 'glass' | 'wood' | 'stone'
export type Finish = 'metal' | 'stone' | 'wood' | 'gloss'
export interface Look {
  arch: Arch
  /** Any CSS colour; glass takes it as a light tint */
  colour: string
  /** The two halves of the ball */
  ball: [{ finish: Finish, colour: string }, { finish: Finish, colour: string }]
}

export const LOOKS: Record<'glass' | 'wood' | 'slate', Look> = {
  glass: { arch: 'glass', colour: '#f2faf8', ball: [{ finish: 'metal', colour: '#e8ab48' }, { finish: 'stone', colour: '#eef0f0' }] },
  wood: { arch: 'wood', colour: '#d79653', ball: [{ finish: 'metal', colour: '#e9ecf0' }, { finish: 'stone', colour: '#8d9396' }] },
  slate: { arch: 'stone', colour: '#767b7a', ball: [{ finish: 'gloss', colour: '#ff5200' }, { finish: 'wood', colour: '#d6a468' }] },
}
