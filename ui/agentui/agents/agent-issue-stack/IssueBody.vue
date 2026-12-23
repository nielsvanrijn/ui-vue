<script lang="ts">
import type { AgentIssue, IssuePriority } from './AgentIssueStack.vue'

const REF_ICON = { pr: 'i-lucide-git-pull-request-arrow', merged: 'i-lucide-git-merge', branch: 'i-lucide-git-branch' } as const
const LIT: Record<IssuePriority, number> = { low: 1, medium: 2, high: 3, urgent: 3 }

export function short(n: number) {
  if (n < 1000) return n.toLocaleString('en-US')
  if (n < 1_000_000) return `${+(n / 1000).toFixed(n < 10_000 ? 1 : 0)}K`
  return `${+(n / 1_000_000).toFixed(1)}M`
}
function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
// The quiet palette owners get when they bring no colour of their own
const OWNER_PALETTE = ['#a651f0', '#4d8dff', '#22a55b', '#f28a2e', '#e84855', '#13b3a0']
function ownerTint(o: { id: string, color?: string }, working?: boolean) {
  return `color-mix(in srgb, ${o.color ?? OWNER_PALETTE[hashId(o.id) % OWNER_PALETTE.length]} ${working ? 85 : 90}%, transparent)`
}
export { REF_ICON }
</script>

<script setup lang="ts">
import PixelMark from '../_shared/PixelMark.vue'
import { hashId, sparsePattern } from '../_shared/pixel-patterns'

defineProps<{ issue: AgentIssue }>()
</script>

<template>
  <div class="flex h-full flex-col px-4 pt-3.5">
    <div class="flex h-6 items-center gap-2">
      <span class="ais-tile grid size-6 shrink-0 place-items-center rounded-[7px]" :style="{ '--ais-tint': issue.color ?? 'currentColor' }">
        <UIcon :name="issue.icon ?? 'i-lucide-circle-dot'" class="size-3.5" />
      </span>
      <span v-if="issue.ref" class="flex min-w-0 items-center gap-1 text-xs font-medium text-(--ais-dim)">
        <UIcon :name="REF_ICON[issue.ref.kind]" class="size-3.5 shrink-0" />
        <span class="truncate">{{ issue.ref.label }}</span>
      </span>
      <span v-if="issue.time" class="min-w-0 flex-1 truncate text-right text-xs text-(--ais-dim)">{{ issue.time }}</span>
    </div>
    <p class="m-0 mt-2.5 truncate text-[14px] leading-5 font-medium text-(--ais-strong)">
      {{ issue.title }}
    </p>
    <p v-if="issue.text" class="m-0 mt-1 line-clamp-2">
      {{ issue.text }}
    </p>
    <div class="mt-auto mb-3.5 flex h-5 items-center gap-2.5 text-xs">
      <span class="inline-flex shrink-0 items-center gap-1.5" :title="`Priority: ${cap(issue.priority ?? 'medium')}`">
        <svg class="size-3.5" viewBox="0 0 14 14" aria-hidden="true">
          <rect
            v-for="b in 3"
            :key="b"
            :x="b * 4 - 2.5"
            :y="12 - b * 3"
            width="3"
            :height="b * 3 + 1"
            rx="0.9"
            :fill="issue.priority === 'urgent' ? 'var(--ais-urgent)' : 'var(--ais-bar)'"
            :opacity="b <= LIT[issue.priority ?? 'medium'] ? 1 : 0.3"
          />
        </svg>
        {{ cap(issue.priority ?? 'medium') }}
      </span>
      <span v-if="issue.users != null" class="inline-flex shrink-0 items-center gap-1.5" :title="`${issue.users.toLocaleString('en-US')} users affected`">
        <UIcon name="i-lucide-users" class="size-3.5 text-(--ais-dim)" />{{ short(issue.users) }}
      </span>
      <span v-else-if="issue.diff" class="inline-flex shrink-0 items-center gap-1.5 tabular-nums" :title="`${issue.diff.add} lines added, ${issue.diff.del} removed`">
        <span>+{{ short(issue.diff.add) }}</span>
        <span>−{{ short(issue.diff.del) }}</span>
      </span>
      <span v-if="issue.owner" class="inline-flex min-w-0 flex-1 items-center justify-end gap-1.5 text-(--ais-dim)">
        <span class="truncate">{{ issue.owner.working ? `${issue.owner.name} is on it` : issue.owner.name }}</span>
        <PixelMark :cells="issue.owner.pattern && /^[01]{9}$/.test(issue.owner.pattern) ? issue.owner.pattern : sparsePattern(issue.owner.id)" :color="ownerTint(issue.owner, issue.owner.working)" :size="16" :twinkle="issue.owner.working" easing="linear" :off-opacity="0.16" />
      </span>
    </div>
  </div>
</template>
