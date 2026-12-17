<script lang="ts">
const firstChar = (word: string) =>
  (typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter().segment(word)[Symbol.iterator]().next().value?.segment
    : Array.from(word)[0]) ?? ''

/** Suffixes that are not a family name – "Christopher Montgomery III" reads "CM" */
const SUFFIX = /^(jr|sr|i{1,3}|iv|v|vi|phd|md|esq)\.?,?$/i

/** First and last word, so "María José de la Cruz y Fernández" reads "MF" */
function initials(name: string) {
  const words = name.split(/\s+/).filter(Boolean)
  const named = words.filter(w => /^\p{L}/u.test(w))
  const list = named.length ? named : words
  const core = list.length > 1 ? list.filter((w, i) => i === 0 || !SUFFIX.test(w)) : list
  const picked = core.length > 1 ? [core[0]!, core[core.length - 1]!] : core
  return picked.map(p => firstChar(p).toUpperCase()).join('') || '?'
}

/** Shows the full text as a tooltip, but only when it is cut off */
function showFull(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement
  const cut = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1
  el.title = cut ? (el.textContent ?? '') : ''
}

</script>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Testimonial } from './TestimonialWall.vue'

// One quote card of the wall; tabindex and focus listeners fall through to the figure
const props = defineProps<{ item: Testimonial }>()

const broken = ref<string | null>(null)
// The dot stays with the role, so a wrap starts cleanly with the company
const meta = computed(() => [props.item.role?.trim(), props.item.company?.trim()].filter(Boolean).join(' · '))
const stars = computed(() => {
  const n = props.item.rating ? Math.min(5, Math.max(1, Math.round(props.item.rating))) : 0
  return Number.isFinite(n) ? n : 0
})
</script>

<template>
  <figure class="twl__card">
    <div v-if="stars" class="twl__stars" role="img" :aria-label="`Rated ${stars} out of 5`">
      <svg v-for="k in 5" :key="k" viewBox="0 0 16 16" aria-hidden="true" :data-on="k <= stars || undefined">
        <path d="M8 1.6l1.9 3.95 4.35.6-3.17 3.03.78 4.32L8 11.43 4.14 13.5l.78-4.32L1.75 6.15l4.35-.6L8 1.6z" />
      </svg>
    </div>
    <blockquote v-if="item.quote.trim()" class="twl__quote">
      <p dir="auto" @pointerenter="showFull">{{ item.quote.trim() }}</p>
    </blockquote>
    <figcaption class="twl__who">
      <img
        v-if="item.avatar && broken !== item.avatar"
        class="twl__avatar"
        :src="item.avatar"
        alt=""
        width="32"
        height="32"
        loading="lazy"
        decoding="async"
        draggable="false"
        @error="broken = item.avatar ?? null"
      >
      <span v-else class="twl__avatar twl__avatar--initials" aria-hidden="true">{{ initials(item.name) }}</span>
      <span class="twl__id">
        <span class="twl__name">
          <span class="twl__name-text" dir="auto" @pointerenter="showFull">{{ item.name.trim() }}</span>
          <svg v-if="item.verified" class="twl__verified" viewBox="0 0 16 16" role="img" aria-label="Verified customer">
            <circle cx="8" cy="8" r="7" />
            <path d="M5.2 8.1l1.9 1.9 3.7-3.8" fill="none" stroke="var(--twl-card)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
        <span v-if="meta" class="twl__meta" dir="auto" @pointerenter="showFull">{{ meta }}</span>
      </span>
    </figcaption>
  </figure>
</template>
