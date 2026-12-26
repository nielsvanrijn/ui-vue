<script setup lang="ts">
import { computed } from 'vue'
import { type Placed, initials, span } from './calendar'

const props = defineProps<{
  p: Placed
  /** Short meetings: one dashed line */
  compact: boolean
  /** Day view – full join label, time next to a compact title */
  wide?: boolean
  selected?: boolean
  /** Whole card is a button (day view: show in the side panel) */
  pickable?: boolean
  /** Title is a button */
  titleButton?: boolean
}>()
const emit = defineEmits<{ pick: [], title: [] }>()

const ev = computed(() => props.p.ev)
const people = computed(() => ev.value.people ?? [])
const shown = computed(() => people.value.slice(0, people.value.length > 4 ? 3 : 4))
const more = computed(() => people.value.length - shown.value.length)
const time = computed(() => span(props.p.from, props.p.to))
const joinLabel = computed(() => (props.wide ? ev.value.link?.label ?? 'Join' : 'Join'))
const label = computed(() => `${ev.value.title}, ${time.value}${people.value.length ? `, with ${people.value.map(x => x.name).join(', ')}` : ''}`)
</script>

<template>
  <div
    class="cal-card group/card absolute @container flex overflow-hidden"
    :class="[`cal-t-${ev.tone ?? 'blue'}`, compact ? 'cal-compact items-center' : 'flex-col', selected && 'cal-selected', pickable && 'cursor-pointer']"
    :role="pickable ? 'button' : undefined"
    :tabindex="pickable ? 0 : undefined"
    :aria-label="pickable ? label : undefined"
    :aria-pressed="pickable ? !!selected : undefined"
    @click="pickable && emit('pick')"
    @keydown.enter.space.self.prevent="pickable && emit('pick')"
  >
    <span class="cal-bar" aria-hidden="true" />
    <template v-if="compact">
      <!-- The time wraps out of sight when the card is too narrow for both -->
      <span class="flex h-5 min-w-0 flex-wrap items-baseline gap-x-1.5 overflow-hidden pr-2 pl-[15px] leading-5">
        <button v-if="titleButton" type="button" class="cal-title-btn truncate text-[13px]" :class="!wide && 'font-medium'" @click.stop="emit('title')">{{ ev.title }}</button>
        <span v-else class="truncate text-[13px]" :class="!wide && 'font-medium'" dir="auto">{{ ev.title }}</span>
        <span v-if="wide" class="shrink-0 text-[11px] opacity-80">{{ time }}</span>
      </span>
    </template>
    <template v-else>
      <div class="min-w-0 pt-1.5 pr-2 pl-[15px]">
        <button v-if="titleButton" type="button" class="cal-title-btn line-clamp-2 text-left text-highlighted" :class="wide ? 'text-[13px]/5' : 'text-xs/4 font-medium'" @click.stop="emit('title')">{{ ev.title }}</button>
        <p v-else class="m-0 line-clamp-2 text-highlighted" :class="wide ? 'text-[13px]/5' : 'text-xs/4 font-medium'" dir="auto">{{ ev.title }}</p>
        <p class="m-0 mt-px truncate text-[11px]/4 text-muted">{{ time }}</p>
      </div>
      <div v-if="people.length" class="mt-1.5 flex shrink-0 pl-[17px] -space-x-[5px]" :aria-label="`With ${people.map(x => x.name).join(', ')}`" role="img">
        <template v-for="x in shown" :key="x.name">
          <img v-if="x.avatar" :src="x.avatar" alt="" :title="x.name" class="cal-av object-cover">
          <span v-else class="cal-av cal-ini" :title="x.name">{{ initials(x.name) }}</span>
        </template>
        <span v-if="more > 0" class="cal-av cal-ini">+{{ more }}</span>
      </div>
      <a
        v-if="ev.link"
        :href="ev.link.href"
        target="_blank"
        rel="noopener"
        class="cal-join mt-auto mb-1.5 flex min-w-0 shrink-0 items-center gap-1.5 self-start pt-1.5 pl-[15px] text-xs/[18px] font-medium"
        :aria-label="`${ev.link.label ?? 'Join'}: ${ev.title}`"
        @click.stop
      >
        <UIcon v-if="!ev.link.icon || typeof ev.link.icon === 'string'" :name="(ev.link.icon as string) || 'i-lucide-video'" class="size-3.5 shrink-0" />
        <component :is="ev.link.icon" v-else class="size-3.5 shrink-0" />
        <template v-if="wide && joinLabel !== 'Join'">
          <span class="hidden truncate @[156px]:inline">{{ joinLabel }}</span>
          <span class="@[156px]:hidden">Join</span>
        </template>
        <span v-else class="truncate">{{ joinLabel }}</span>
      </a>
    </template>
  </div>
</template>
