import type { Component } from 'vue'

/** An Iconify name, optionally with a colour or class (`dark:invert` for black marks), or a component */
export type RunIcon = string | { icon: string, color?: string, class?: string } | Component

export type RunAgentState = 'queued' | 'working' | 'done'
export type RunState = 'running' | 'done' | 'stopped'

export interface RunLead {
  id: string
  name: string
  /** The maker's logo; without it the agent's pixel mark */
  logo?: RunIcon
  /** Colour of the pixel mark */
  color?: string
}

export interface RunAgent extends RunLead {
  /** Three to five words */
  task?: string
  state?: RunAgentState
}

export interface AgentRun {
  id: string
  title: string
  lead: RunLead
  agents: RunAgent[]
  /** Replaces the line under the title once all subagents are done */
  result?: string
}

export interface RunStat {
  label: string
  value: string | number
  icon?: RunIcon
}

export function runIcon(icon: RunIcon): { icon?: string, color?: string, class?: string, is?: Component } {
  if (typeof icon === 'string') return { icon }
  const named = icon as { icon?: unknown, color?: string, class?: string }
  return typeof named.icon === 'string' ? { icon: named.icon, color: named.color, class: named.class } : { is: icon as Component }
}

/** 3.9s, 2m 05s or 1h 02m */
export function formatRunTime(ms: number) {
  const s = Math.max(0, ms) / 1000
  if (s < 59.95) return `${s.toFixed(1)}s`
  const whole = Math.floor(s)
  const m = Math.floor(whole / 60)
  const two = (n: number) => String(n).padStart(2, '0')
  return m < 60 ? `${m}m ${two(whole % 60)}s` : `${Math.floor(m / 60)}h ${two(m % 60)}m`
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
