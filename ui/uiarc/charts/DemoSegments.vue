<script setup lang="ts">
import { nextTick, onMounted, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'

const props = defineProps<{ options: { value: string, label: string }[], label: string }>()
const value = defineModel<string>({ required: true })

const track = useTemplateRef<HTMLElement>('track')
const pill = ref<Record<string, string>>()
/** The pill glides after a click, not on load, on a resize or with the keyboard */
const glide = ref(false)

function place() {
  const el = track.value?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (el) pill.value = { width: `${el.offsetWidth}px`, transform: `translateX(${el.offsetLeft}px)` }
}
function key(e: KeyboardEvent) {
  const last = props.options.length - 1
  const at = props.options.findIndex(o => o.value === value.value)
  const to = { ArrowRight: at === last ? 0 : at + 1, ArrowDown: at === last ? 0 : at + 1, ArrowLeft: at ? at - 1 : last, ArrowUp: at ? at - 1 : last, Home: 0, End: last }[e.key]
  if (to === undefined) return
  e.preventDefault()
  glide.value = false
  value.value = props.options[to]!.value
  nextTick(() => track.value?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus())
}

watch(value, place, { flush: 'post' })
let sizes: ResizeObserver | undefined
onMounted(() => {
  sizes = new ResizeObserver(place)
  sizes.observe(track.value!)
})
onBeforeUnmount(() => sizes?.disconnect())
</script>

<template>
  <div role="group" :aria-label="label" class="inline-flex max-w-full rounded-[14px] bg-elevated/80 ring ring-default/70 ring-inset dark:bg-muted/45 dark:ring-default">
    <div ref="track" class="relative isolate flex gap-0.5 p-1">
      <span
        class="absolute top-1 bottom-1 left-0 -z-10 rounded-[10px] bg-default ring ring-default/70 ring-inset dark:ring-default motion-reduce:transition-none"
        :class="[glide && 'transition-[width,transform] duration-240 ease-(--arc-ease-spring)', !pill && 'opacity-0']"
        :style="pill"
        aria-hidden="true"
      />
      <button
        v-for="o in options"
        :key="o.value"
        type="button"
        class="h-7.5 cursor-pointer rounded-[10px] px-3 text-[13px]/[18.85px] font-medium whitespace-nowrap transition-colors duration-140 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--arc-accent) pointer-coarse:h-11 pointer-coarse:min-w-11"
        :class="value === o.value ? 'text-(--arc-link)' : 'text-muted hover:text-highlighted'"
        :aria-pressed="value === o.value"
        :tabindex="value === o.value ? 0 : -1"
        @click="glide = $event.detail > 0; value = o.value"
        @keydown="key"
      >
        {{ o.label }}
      </button>
    </div>
  </div>
</template>
