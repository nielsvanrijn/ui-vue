export type MemojiAvatarState = 'idle' | 'thinking' | 'working' | 'working-hard' | 'sleeping'

export interface MemojiAvatarProps {
  /** URL of the GLB model */
  src: string
  state?: MemojiAvatarState
  /** Width and height: px or a CSS length */
  size?: number | string
  /** Pace of the animation; give avatars side by side their own, so they don't move in step */
  speed?: number
  /** Shows the state as a still */
  paused?: boolean
  /** What screen readers call it; the state is added */
  label?: string
}
