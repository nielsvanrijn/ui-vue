<script setup lang="ts">
import type { Piece } from './cursors'

defineProps<{
  pieces: Piece[]
  ink: (agent: string) => string
  faded: (agent: string) => boolean
  label: (id: string) => string
  openId?: string | null
}>()
const emit = defineEmits<{
  open: [id: string, el: HTMLElement]
  key: [id: string, e: KeyboardEvent]
  leave: [e: FocusEvent]
}>()
</script>

<template>
  <template v-for="(p, i) in pieces" :key="i">
    <span
      v-if="p.kind === 'text'"
      :class="p.sel && 'acu-sel'"
      :style="p.sel ? { '--ink': ink(p.sel), opacity: faded(p.sel) ? 0.55 : undefined } : undefined"
    >{{ p.text }}</span>
    <span v-else-if="p.kind === 'caret'" class="acu-caret" :data-acu-a="p.agent" :data-faded="faded(p.agent) || undefined" :style="{ '--ink': ink(p.agent) }" aria-hidden="true">&#8203;</span>
    <span v-else-if="p.kind === 'pin'" class="acu-anchor" :data-acu-c="p.comment" aria-hidden="true">&#8203;</span>
    <span
      v-else
      role="button"
      tabindex="0"
      class="acu-sug rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-primary"
      :data-acu-sug="p.id"
      :data-open="openId === p.id || undefined"
      :aria-label="label(p.id)"
      :aria-haspopup="'dialog'"
      :aria-expanded="openId === p.id"
      :style="{ '--ink': ink(p.agent) }"
      @click="emit('open', p.id, $event.currentTarget as HTMLElement)"
      @focus="emit('open', p.id, $event.currentTarget as HTMLElement)"
      @keydown="emit('key', p.id, $event)"
      @focusout="emit('leave', $event)"
    >
      <span class="acu-del">
        <template v-for="(d, j) in p.del" :key="j">
          <span v-if="d.kind === 'text'" :class="d.sel && 'acu-sel'" :style="d.sel ? { '--ink': ink(d.sel) } : undefined">{{ d.text }}</span>
          <span v-else-if="d.kind === 'caret'" class="acu-caret" :data-acu-a="d.agent" :style="{ '--ink': ink(d.agent) }" aria-hidden="true">&#8203;</span>
          <span v-else-if="d.kind === 'pin'" class="acu-anchor" :data-acu-c="d.comment" aria-hidden="true">&#8203;</span>
        </template>
      </span><span class="acu-ins"><template v-for="(d, j) in p.ins" :key="j">
        <span v-if="d.kind === 'text'" :class="d.sel && 'acu-sel'" :style="d.sel ? { '--ink': ink(d.sel) } : undefined">{{ d.text }}</span>
        <span v-else-if="d.kind === 'caret'" class="acu-caret" :data-acu-a="d.agent" :style="{ '--ink': ink(d.agent) }" aria-hidden="true">&#8203;</span>
      </template></span>
    </span>
  </template>
</template>
