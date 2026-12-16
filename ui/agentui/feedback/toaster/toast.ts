import { shallowReactive } from 'vue'

export type ToastId = string | number
export type ToastType = 'default' | 'success' | 'error' | 'info' | 'loading'

export interface ToastAction {
  label: string
  /** Closes the toast unless it calls event.preventDefault() */
  onClick: (event: MouseEvent) => void
}

export interface ToastOptions {
  /** Pass an existing id to update that toast in place */
  id?: ToastId
  description?: string
  action?: ToastAction
  /** ms on screen; Infinity keeps it open */
  duration?: number
  /** Iconify name, shown instead of the type's icon */
  icon?: string
  /** Only the <Toaster> with this id shows it */
  toaster?: string
  onDismiss?: (id: ToastId) => void
}

export interface ToastRecord extends Omit<ToastOptions, 'id'> {
  id: ToastId
  type: ToastType
  title: string
  /** Bumps on every update – restarts the timer and crossfades the text */
  version: number
  createdAt: number
  /** Set while the toast animates out */
  closing?: 'fade' | 'left' | 'right' | 'up' | 'down'
}

export type ToastMessage = string | { title: string, description?: string }
export interface PromiseMessages<T> {
  loading: ToastMessage
  success: ToastMessage | ((result: T) => ToastMessage)
  error: ToastMessage | ((error: unknown) => ToastMessage)
}

/** Shared by every <Toaster> on the page */
export const toastStore = shallowReactive({ list: [] as ToastRecord[] })

let seq = 0

function upsert(type: ToastType, title: string, options: ToastOptions = {}): ToastId {
  const { id: given, ...rest } = options
  const at = given === undefined ? -1 : toastStore.list.findIndex(t => t.id === given)
  if (at >= 0) {
    const prev = toastStore.list[at]!
    const next: ToastRecord = { ...prev, ...rest, type, title, version: prev.version + 1, closing: undefined }
    toastStore.list = toastStore.list.map((t, i) => (i === at ? next : t))
    return next.id
  }
  const id = given ?? `t${++seq}`
  toastStore.list = [...toastStore.list, { ...rest, id, type, title, version: 0, createdAt: Date.now() }]
  return id
}

function asMessage(m: ToastMessage) {
  return typeof m === 'string' ? { title: m } : m
}

function dismiss(id?: ToastId) {
  const hit = (t: ToastRecord) => id === undefined || t.id === id
  toastStore.list = toastStore.list.map(t => (hit(t) && !t.closing ? { ...t, closing: 'fade' } : t))
}

/** Swipes pick the direction the toast flies out to */
export function closeToast(id: ToastId, how: NonNullable<ToastRecord['closing']> = 'fade') {
  toastStore.list = toastStore.list.map(t => (t.id === id && !t.closing ? { ...t, closing: how } : t))
}

/** Called by <Toaster> once the toast has animated out */
export function removeToast(id: ToastId) {
  const t = toastStore.list.find(x => x.id === id)
  toastStore.list = toastStore.list.filter(x => x.id !== id)
  t?.onDismiss?.(id)
}

function promise<T>(input: Promise<T> | (() => Promise<T>), messages: PromiseMessages<T>, options: ToastOptions = {}): Promise<T> {
  const first = asMessage(messages.loading)
  const id = upsert('loading', first.title, { ...options, description: first.description, duration: Infinity })
  const p = typeof input === 'function' ? input() : input
  p.then(
    (res) => {
      const m = typeof messages.success === 'function' ? messages.success(res) : messages.success
      upsert('success', asMessage(m).title, { ...options, id, description: asMessage(m).description, duration: options.duration })
    },
    (err) => {
      const m = typeof messages.error === 'function' ? messages.error(err) : messages.error
      upsert('error', asMessage(m).title, { ...options, id, description: asMessage(m).description, duration: options.duration })
    },
  )
  return p
}

/** Shows a toast from anywhere – no hook or context needed */
export const toast = Object.assign(
  (title: string, options?: ToastOptions) => upsert('default', title, options),
  {
    success: (title: string, options?: ToastOptions) => upsert('success', title, options),
    error: (title: string, options?: ToastOptions) => upsert('error', title, options),
    info: (title: string, options?: ToastOptions) => upsert('info', title, options),
    loading: (title: string, options?: ToastOptions) => upsert('loading', title, { duration: Infinity, ...options }),
    promise,
    dismiss,
  },
)
