import type { Component } from 'vue'

export interface DecisionAgent {
  id: string
  name: string
  /** Any CSS colour, for the agent's pixel mark */
  color?: string
}

export interface DecisionPerson {
  name: string
  email?: string
  avatar?: string
}

export interface DecisionEmail {
  type: 'email'
  /** Names the tab when an item has several contents */
  label?: string
  to: DecisionPerson
  subject: string
  body: string
  /** The message it answers, shown under it */
  replyTo?: { from: DecisionPerson, at?: string, text: string }
}

export interface DecisionCode {
  type: 'code'
  label?: string
  /** Each file with its unified diff */
  files: { path: string, diff: string }[]
}

export interface DecisionImage {
  id: string
  label: string
  src?: string
  /** Drawn in place of a picture; it gets the full size of its frame */
  node?: Component
  note?: string
}

export interface DecisionImages {
  type: 'images'
  label?: string
  images: DecisionImage[]
  /** single: one after the other · compare: two under a line you drag · pick: choose one */
  mode?: 'single' | 'compare' | 'pick'
  /** pick: the id of the agent's own choice, picked at the start */
  recommended?: string
  /** Width / height of the frame; 1.6 by default */
  ratio?: number
}

export interface DecisionChange {
  id: string
  /** The old words */
  remove?: string
  /** The new words */
  insert?: string
}

export interface DecisionDocument {
  type: 'document'
  label?: string
  title: string
  meta?: string
  sections: { heading?: string, text: (string | DecisionChange)[] }[]
}

export interface DecisionCustom {
  type: 'custom'
  label?: string
  node: Component
  /** Iconify name on the row and the tab */
  icon?: string
}

export type DecisionContent = DecisionEmail | DecisionCode | DecisionImages | DecisionDocument | DecisionCustom
export type DecisionKind = DecisionContent['type']

export interface DecisionButton {
  label: string
  /** What the button says once it's answered */
  done: string
}

export interface DecisionItem {
  id: string
  /** A real question the two buttons answer */
  question: string
  /** The agent's reason, in one or two sentences */
  context?: string
  agent: DecisionAgent
  /** When it was asked, epoch ms */
  at: number
  content: DecisionContent[]
  primary: DecisionButton
  secondary: DecisionButton
}

export interface DecisionAnswer {
  verdict: 'primary' | 'secondary' | 'changes'
  /** Your own words */
  note?: string
  /** The picked image's id */
  image?: string
  /** The email as you left it */
  email?: { to: DecisionPerson, subject: string, body: string }
  /** Ids of the document changes you turned down */
  rejected?: string[]
}

/** What you did to an open item before answering it */
export interface DecisionDraft {
  tab: number
  note: string
  image?: string
  body?: string
  rejected: string[]
}

export const KIND: Record<DecisionKind, { label: string, icon: string }> = {
  email: { label: 'Email', icon: 'i-hugeicons-mail-01' },
  code: { label: 'Code', icon: 'i-hugeicons-source-code' },
  images: { label: 'Images', icon: 'i-hugeicons-image-01' },
  document: { label: 'Document', icon: 'i-hugeicons-file-02' },
  custom: { label: 'Details', icon: 'i-hugeicons-note-01' },
}
export const contentIcon = (c: DecisionContent) => (c.type === 'custom' && c.icon) || KIND[c.type].icon
export const contentLabel = (c: DecisionContent) => c.label ?? KIND[c.type].label

export function ago(ms: number) {
  const min = Math.floor(ms / 60_000)
  if (min < 1) return 'now'
  if (min < 60) return `${min}m`
  if (min < 60 * 24) return `${Math.floor(min / 60)}h`
  return `${Math.floor(min / 60 / 24)}d`
}

export interface DiffLine {
  type: 'add' | 'remove' | 'same' | 'gap'
  /** Removed lines count in the old file, all others in the new one */
  n?: number
  text: string
}

/** The lines of a unified diff with their numbers; file headers are left out, hunks after the first start with a gap */
export function parseDiff(diff: string): DiffLine[] {
  const out: DiffLine[] = []
  let old = 1
  let now = 1
  let inHunk = false
  for (const line of diff.replace(/\r/g, '').replace(/\n$/, '').split('\n')) {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
    if (hunk) {
      old = Number(hunk[1])
      now = Number(hunk[2])
      if (out.length) out.push({ type: 'gap', text: '' })
      inHunk = true
    }
    else if (!inHunk && /^(diff |index |--- |\+\+\+ |new file|deleted file|similarity|rename )/.test(line)) continue
    else if (line.startsWith('\\')) continue
    else if (line.startsWith('+')) out.push({ type: 'add', n: now++, text: line.slice(1) })
    else if (line.startsWith('-')) out.push({ type: 'remove', n: old++, text: line.slice(1) })
    else {
      out.push({ type: 'same', n: now++, text: line.replace(/^ /, '') })
      old++
    }
  }
  return out
}
