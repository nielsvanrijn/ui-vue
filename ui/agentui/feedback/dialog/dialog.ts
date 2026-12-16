export interface Opener { current: HTMLElement | null }

/** How long the way out takes – the backdrop and the card fade, a sheet slides down */
export const EXIT_MS = 200

export const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const FOCUSABLE = 'input, textarea, select, button, [href], [tabindex], [contenteditable=\'true\']'

/** The controls inside that are shown and reachable by Tab */
export function controls(root: Element | null) {
  return root
    ? [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        el => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && el.getClientRects().length > 0,
      )
    : []
}
export const firstControl = (root: Element | null) => controls(root)[0] ?? null

/** Contained: Tab and Shift+Tab go round inside, like the browser does for a modal */
export function trapTab(e: KeyboardEvent, root: HTMLElement) {
  const list = controls(root)
  if (!list.length) return e.preventDefault()
  const first = list[0]!
  const last = list[list.length - 1]!
  const at = document.activeElement
  const outside = !at || !list.includes(at as HTMLElement)
  if (e.shiftKey && (at === first || outside)) {
    e.preventDefault()
    last.focus()
  }
  else if (!e.shiftKey && (at === last || outside)) {
    e.preventDefault()
    first.focus()
  }
}

// Counted, so stacked dialogs unlock only once the last one closes
let locks = 0
let saved: { overflow: string, gutter: string } | null = null
export function lockScroll() {
  if (locks++ > 0) return
  const html = document.documentElement
  // The scrollbar's room is kept, so the page doesn't shift sideways
  const bar = window.innerWidth - html.clientWidth
  saved = { overflow: html.style.overflow, gutter: html.style.scrollbarGutter }
  html.style.overflow = 'hidden'
  if (bar > 0) html.style.scrollbarGutter = 'stable'
}
export function unlockScroll() {
  if (--locks > 0 || !saved) return
  locks = 0
  const html = document.documentElement
  html.style.overflow = saved.overflow
  html.style.scrollbarGutter = saved.gutter
  saved = null
}

/** Props for the element in the trigger slot: `<template #trigger="{ props }"><button v-bind="props">` */
export interface DialogTriggerProps {
  'onClick': (e: MouseEvent) => void
  'aria-haspopup': 'dialog'
  'aria-expanded': boolean
}
