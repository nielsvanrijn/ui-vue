export type KbdPlatform = 'mac' | 'other'

interface Named { mac: string, other: string, spoken: [mac: string, other: string], glyph?: boolean }

const NAMED: Record<string, Named> = {
  mod: { mac: '⌘', other: 'Ctrl', spoken: ['Command', 'Control'], glyph: true },
  cmd: { mac: '⌘', other: '⌘', spoken: ['Command', 'Command'], glyph: true },
  ctrl: { mac: '⌃', other: 'Ctrl', spoken: ['Control', 'Control'], glyph: true },
  alt: { mac: '⌥', other: 'Alt', spoken: ['Option', 'Alt'], glyph: true },
  shift: { mac: '⇧', other: 'Shift', spoken: ['Shift', 'Shift'], glyph: true },
  enter: { mac: '↵', other: 'Enter', spoken: ['Return', 'Enter'], glyph: true },
  esc: { mac: 'Esc', other: 'Esc', spoken: ['Escape', 'Escape'] },
  tab: { mac: 'Tab', other: 'Tab', spoken: ['Tab', 'Tab'] },
  space: { mac: 'Space', other: 'Space', spoken: ['Space', 'Space'] },
  backspace: { mac: '⌫', other: 'Backspace', spoken: ['Delete', 'Backspace'], glyph: true },
  delete: { mac: '⌦', other: 'Del', spoken: ['Forward delete', 'Delete'], glyph: true },
  up: { mac: '↑', other: '↑', spoken: ['Up arrow', 'Up arrow'], glyph: true },
  down: { mac: '↓', other: '↓', spoken: ['Down arrow', 'Down arrow'], glyph: true },
  left: { mac: '←', other: '←', spoken: ['Left arrow', 'Left arrow'], glyph: true },
  right: { mac: '→', other: '→', spoken: ['Right arrow', 'Right arrow'], glyph: true },
  pageup: { mac: 'PgUp', other: 'PgUp', spoken: ['Page up', 'Page up'] },
  pagedown: { mac: 'PgDn', other: 'PgDn', spoken: ['Page down', 'Page down'] },
  home: { mac: 'Home', other: 'Home', spoken: ['Home', 'Home'] },
  end: { mac: 'End', other: 'End', spoken: ['End', 'End'] },
}

/** Other spellings people use for the same key */
const ALIAS: Record<string, string> = {
  'command': 'cmd', 'meta': 'cmd', '⌘': 'cmd', 'control': 'ctrl', 'option': 'alt', 'opt': 'alt', 'return': 'enter', 'escape': 'esc',
  'del': 'delete', 'arrowup': 'up', 'arrowdown': 'down', 'arrowleft': 'left', 'arrowright': 'right', 'pgup': 'pageup', 'pgdn': 'pagedown',
}

/** Spoken names for punctuation a screen reader might skip */
const SPOKEN: Record<string, string> = {
  '.': 'Period', ',': 'Comma', '/': 'Slash', '\\': 'Backslash', '?': 'Question mark', '[': 'Left bracket',
  ']': 'Right bracket', '-': 'Minus', '+': 'Plus', '=': 'Equals', ';': 'Semicolon', '\'': 'Quote', '`': 'Backtick',
}

export interface KeyPart { label: string, spoken: string, glyph: boolean }

export function describeKey(raw: string, os: KbdPlatform): KeyPart {
  const key = raw.trim()
  const id = ALIAS[key.toLowerCase()] ?? key.toLowerCase()
  const named = NAMED[id]
  if (named) {
    const mac = os === 'mac'
    const label = mac ? named.mac : named.other
    return { label, spoken: named.spoken[mac ? 0 : 1], glyph: !!named.glyph && label.length === 1 }
  }
  // A single letter reads as a capital, like on the key itself
  const label = key.length === 1 ? key.toUpperCase() : key
  return { label, spoken: SPOKEN[key] ?? label, glyph: false }
}

export function detectMac() {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
  return /mac|iphone|ipad|ipod/i.test(nav.userAgentData?.platform || nav.platform || nav.userAgent || '')
}
