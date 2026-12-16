import type { Component } from 'vue'

export interface StreamAgent {
  id: string
  name: string
  model?: string
  /** Nine 0/1 cells for the pixel mark, row by row; derived from the id when left out */
  pattern?: number[]
  /** Swaps the pixel mark for a logo: an Iconify name, an image URL or a component */
  avatar?: string | Component
}

export type StreamKind = 'ask' | 'reply' | 'handoff' | 'share' | 'question' | 'spawn'
export type AttachmentKind = 'file' | 'folder' | 'table' | 'link' | 'tool' | 'image'

export interface StreamAttachment {
  label: string
  kind?: AttachmentKind
  /** Text, a list of lines, or table rows (first row is the header) */
  preview?: string | string[] | string[][]
  meta?: string
}

export interface StreamDetails {
  facts?: { label: string, value: string }[]
  items?: string[]
}

export interface StreamMessage {
  id: string
  /** An agent id or "you" */
  from: string
  /** An agent id, "you" or "all" */
  to: string
  kind: StreamKind
  text: string
  at?: string
  replyTo?: string
  typing?: boolean
  attachments?: StreamAttachment[]
  details?: StreamDetails
}

export interface StreamSend {
  text: string
  to: string[]
  replyTo?: string
}

export const PALETTE = ['rgb(0 96 226 / 0.78)', 'rgb(166 81 240 / 0.85)', 'rgb(20 179 240 / 0.8)', 'rgb(242 138 46 / 0.82)', 'rgb(34 168 94 / 0.82)', 'rgb(226 64 140 / 0.8)', 'rgb(20 160 150 / 0.8)', 'rgb(214 160 0 / 0.85)']

export const ATTACH_ICON: Record<AttachmentKind, string> = {
  file: 'i-lucide-file',
  folder: 'i-lucide-folder',
  table: 'i-lucide-file-spreadsheet',
  link: 'i-lucide-link',
  tool: 'i-lucide-code',
  image: 'i-lucide-image',
}

export function attachmentKind(a: StreamAttachment): AttachmentKind {
  if (a.kind) return a.kind
  if (a.label.endsWith('/')) return 'folder'
  if (/\.(csv|tsv|xlsx?)$/i.test(a.label)) return 'table'
  if (/\.(png|jpe?g|gif|webp|svg)$/i.test(a.label)) return 'image'
  if (/\.\w{1,5}$/.test(a.label)) return 'file'
  return 'link'
}

export function isTable(p: StreamAttachment['preview']): p is string[][] {
  return Array.isArray(p) && Array.isArray(p[0])
}

/** Splits text around the names that have a logo */
export function withLogos(text: string, names: string[]): { text: string, logo?: string }[] {
  if (!names.length) return [{ text }]
  const esc = names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length)
  const re = new RegExp(`\\b(${esc.join('|')})\\b`, 'g')
  const out: { text: string, logo?: string }[] = []
  let last = 0
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index) })
    out.push({ text: m[0], logo: m[0] })
    last = m.index! + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}
