import { onMounted, onScopeDispose, readonly, ref, shallowRef, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { getAudioContext } from './audio'

export type MicrophoneState = 'idle' | 'requesting' | 'live' | 'denied' | 'unsupported' | 'error'

export interface UseMicrophoneOptions {
  /**
   * Extra `getUserMedia` audio constraints. The defaults turn echo cancellation, noise suppression
   * and auto gain off, so the effect sees the real dynamics of the voice
   */
  constraints?: MaybeRefOrGetter<MediaTrackConstraints | undefined>
  /** Ask for the microphone on mount rather than waiting for `start()` */
  autoStart?: boolean
}

const DEFAULT_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
}

const isSupported = () => typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'
const stopTracks = (stream: MediaStream) => stream.getTracks().forEach(t => t.stop())

/**
 * Microphone access for `<VoiceBeam :stream="stream">`. Call `start()` from a click, so Safari lets audio start.
 * The tracks stop on unmount, and the state falls back to 'idle' when the browser ends them.
 */
export function useMicrophone(options: UseMicrophoneOptions = {}) {
  const stream = shallowRef<MediaStream | null>(null)
  const state = ref<MicrophoneState>('idle')
  const error = shallowRef<Error | null>(null)
  const supported = ref(true)
  let pending: Promise<MediaStream | null> | null = null
  // Raised by stop() and on unmount, so a permission granted after that is handed straight back
  let request = 0

  function stop() {
    request++
    pending = null
    const current = stream.value
    stream.value = null
    if (current) stopTracks(current)
    state.value = isSupported() ? 'idle' : 'unsupported'
  }

  async function open(id: number): Promise<MediaStream | null> {
    try {
      const next = await navigator.mediaDevices.getUserMedia({
        audio: { ...DEFAULT_CONSTRAINTS, ...toValue(options.constraints) },
      })
      if (id !== request) {
        stopTracks(next)
        return null
      }
      stream.value = next
      state.value = 'live'
      const onEnded = () => {
        if (stream.value !== next) return
        stream.value = null
        state.value = 'idle'
      }
      next.getAudioTracks().forEach(t => t.addEventListener('ended', onEnded))
      return next
    } catch (e) {
      if (id !== request) return null
      const err = e instanceof Error ? e : new Error(String(e))
      error.value = err
      state.value = err.name === 'NotAllowedError' || err.name === 'SecurityError' ? 'denied' : 'error'
      return null
    } finally {
      if (id === request) pending = null
    }
  }

  async function start(): Promise<MediaStream | null> {
    if (!isSupported()) {
      state.value = 'unsupported'
      return null
    }
    if (stream.value) return stream.value
    if (pending) return pending
    // Creates and resumes the shared context while the browser still sees the click
    getAudioContext()
    state.value = 'requesting'
    error.value = null
    pending = open(++request)
    return pending
  }

  onMounted(() => {
    supported.value = isSupported()
    if (!supported.value) state.value = 'unsupported'
    if (options.autoStart) void start()
  })
  onScopeDispose(stop)

  return {
    /** The live stream to hand to the component, or null */
    stream,
    state: readonly(state),
    /** The error behind a 'denied' or 'error' state */
    error,
    /** Whether this browser can capture audio at all */
    supported: readonly(supported),
    start,
    /** Stops every track and drops the stream */
    stop,
  }
}
