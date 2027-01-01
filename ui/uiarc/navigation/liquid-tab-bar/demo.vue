<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'
import DemoSegments from '../../charts/DemoSegments.vue'
import LiquidTabBar, { liquidPanelId, liquidTabId } from './LiquidTabBar.vue'
import type { LiquidTab } from './LiquidTabBar.vue'

const icon = (name: string) => ({ icon: name, activeIcon: name })
const TABS: LiquidTab[] = [
  { value: 'today', label: 'Today', ...icon('i-hugeicons-home-01') },
  { value: 'shelf', label: 'Shelf', ...icon('i-hugeicons-bookmark-02') },
  { value: 'clubs', label: 'Clubs', ...icon('i-hugeicons-bubble-chat'), badge: 3, badgeLabel: '3 new replies' },
  { value: 'reader', label: 'Reader', ...icon('i-hugeicons-user') },
]
const NOTES: Record<string, string> = { today: 'Your reading', shelf: '5 books waiting', clubs: '3 new replies', reader: 'Your reader card' }

const id = useId()
const tab = ref('today')
const labels = ref<'active' | 'always' | 'none'>('active')

/** Four open labels need more room than a phone has */
const roomy = ref(true)
const root = useTemplateRef<HTMLElement>('root')
let sizes: ResizeObserver | undefined
onMounted(() => {
  sizes = new ResizeObserver(() => {
    roomy.value = root.value!.clientWidth >= 420
    if (!roomy.value && labels.value === 'always') labels.value = 'active'
  })
  sizes.observe(root.value!)
})
onBeforeUnmount(() => sizes?.disconnect())
</script>

<template>
  <div ref="root" class="mx-auto grid w-full max-w-140 justify-items-center gap-4">
    <div class="grid min-h-50 content-center justify-items-center gap-4">
      <LiquidTabBar :id="id" v-model:value="tab" :tabs="TABS" :labels="labels" />
      <div class="grid justify-items-center">
        <Transition
          v-for="(note, key) in NOTES"
          :key="key"
          enter-active-class="transition-opacity duration-140 ease-out motion-reduce:transition-none"
          leave-active-class="transition-opacity duration-140 ease-out motion-reduce:transition-none"
          enter-from-class="opacity-0"
          leave-to-class="opacity-0"
        >
          <p v-if="tab === key" :id="liquidPanelId(id, key)" class="col-start-1 row-start-1 text-[13px]/[1.45] tracking-[-0.005em] text-muted" role="tabpanel" :aria-labelledby="liquidTabId(id, key)">
            {{ note }}
          </p>
        </Transition>
      </div>
    </div>
    <DemoSegments
      v-model="labels"
      label="Tab labels"
      :options="[{ value: 'active', label: 'Active label' }, ...roomy ? [{ value: 'always', label: 'All labels' }] : [], { value: 'none', label: 'Icons only' }]"
    />
  </div>
</template>
