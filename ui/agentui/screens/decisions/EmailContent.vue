<script setup lang="ts">
import Avatar from '../../data-display/avatar/Avatar.vue'
import type { DecisionEmail } from './decisions'

defineProps<{ content: DecisionEmail, readonly?: boolean }>()
const body = defineModel<string>('body', { required: true })
</script>

<template>
  <div class="grid gap-3">
    <div class="dcs-card rounded-[10px] text-[13px]/5">
      <div class="dcs-mail-row flex flex-wrap items-center gap-x-2 py-3">
        <span class="w-14 text-(--as-muted)">To</span>
        <Avatar :size="20" :name="content.to.name" :src="content.to.avatar" aria-hidden="true" />
        <span class="text-(--as-ink)" dir="auto">{{ content.to.name }}</span>
        <span v-if="content.to.email" class="dcs-mail-address min-w-0 truncate text-(--as-muted)" :title="content.to.email" dir="ltr">{{ content.to.email }}</span>
      </div>
      <div class="dcs-mail-row flex items-start gap-x-2 py-3">
        <span class="w-14 shrink-0 text-(--as-muted)">Subject</span>
        <span class="min-w-0 text-(--as-ink)" dir="auto">{{ content.subject }}</span>
      </div>
      <!-- The copy under the field gives it its height, so it grows with the text -->
      <div class="dcs-grow dcs-mail-body grid rounded-b-[10px]" :data-text="`${body}\n`">
        <textarea
          v-model="body"
          class="dcs-body resize-none overflow-hidden rounded-b-[10px] bg-transparent text-(--as-ink) outline-none"
          rows="1"
          dir="auto"
          aria-label="Email text"
          :readonly="readonly"
        />
      </div>
    </div>
    <div v-if="content.replyTo" class="rounded-[10px] bg-(--as-chip) px-5 pt-3.5 pb-4 text-[13px]/5">
      <p class="m-0 flex min-w-0 items-center gap-2">
        <Avatar :size="20" :name="content.replyTo.from.name" :src="content.replyTo.from.avatar" aria-hidden="true" />
        <span class="truncate text-(--as-ink)" dir="auto">{{ content.replyTo.from.name }}</span>
        <span v-if="content.replyTo.at" class="shrink-0 text-(--as-muted)">{{ content.replyTo.at }}</span>
      </p>
      <blockquote class="m-0 mt-1.5 whitespace-pre-line text-(--as-text)" dir="auto">
        {{ content.replyTo.text }}
      </blockquote>
    </div>
  </div>
</template>

<style>
.dcs-mail-row { margin: 0 20px; box-shadow: inset 0 -0.5px 0 var(--as-line); }
.dcs-grow > *, .dcs-grow::after { grid-area: 1 / 1; min-width: 0; font: inherit; }
.dcs-grow::after { content: attr(data-text); visibility: hidden; white-space: pre-wrap; overflow-wrap: anywhere; pointer-events: none; }
.dcs-grow > textarea { overflow-wrap: anywhere; }
.dcs-mail-body { font-size: 14px; line-height: 22px; }
.dcs-mail-body > *, .dcs-mail-body::after { padding: 20px; }
.dcs-mail-body:focus-within { box-shadow: inset 0 0 0 1px var(--dcs-field-edge); }
.dcs-mail-body:focus-within:has(:read-only) { box-shadow: none; }
@container dcs (max-width: 679px) {
  .dcs-mail-address { flex-basis: 100%; padding-inline-start: 92px; }
}
@media (hover: none) and (pointer: coarse) {
  .dcs-mail-body { font-size: 16px; line-height: 24px; }
}
</style>
