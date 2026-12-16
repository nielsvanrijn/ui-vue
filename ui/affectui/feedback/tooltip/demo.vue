<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import IconButton from '../../buttons/icon-button/IconButton.vue'
import Tooltip from './Tooltip.vue'

const title = 'Summarise last week\'s support tickets and draft replies for the billing team'
const pinned = ref(false)
const liked = ref(true)
// The first label shows on its own until the pointer or the focus comes into the card
const searchOpen = ref<boolean | undefined>(true)
const handsOff = () => (searchOpen.value = undefined)

let timer: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  timer = setTimeout(handsOff, 4000)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="grid w-full place-items-center px-6 py-24">
    <section class="tipd" aria-label="Run" @pointerenter="handsOff" @focusin="handsOff">
      <div class="tipd__head">
        <Tooltip :content="title" side="bottom" align="start">
          <button type="button" class="tipd__title">{{ title }}</button>
        </Tooltip>
        <div class="tipd__tools" role="toolbar" aria-label="Run tools">
          <Tooltip v-model:open="searchOpen" content="Search runs" shortcut="⌘K" side="bottom">
            <IconButton icon="i-lucide-search" label="Search runs" title="" variant="secondary" />
          </Tooltip>
          <Tooltip content="Filter" side="bottom">
            <IconButton icon="i-lucide-sliders-horizontal" label="Filter" title="" variant="secondary" />
          </Tooltip>
          <Tooltip :content="pinned ? 'Unpin run' : 'Pin run'" side="bottom">
            <IconButton icon="i-lucide-pin" label="Pin run" title="" variant="secondary" :pressed="pinned" @click="pinned = !pinned" />
          </Tooltip>
          <Tooltip content="Share" shortcut="⇧⌘S" side="bottom">
            <IconButton icon="i-lucide-share-2" label="Share" title="" variant="secondary" />
          </Tooltip>
        </div>
      </div>
      <div class="tipd__reply">
        <p class="tipd__text">
          Summarised 14 support tickets – three mention the export timeout, so I drafted a reply and opened a fix in billing-api.
        </p>
        <div class="tipd__actions" role="toolbar" aria-label="Reply actions">
          <Tooltip content="Copy" shortcut="⌘C">
            <IconButton icon="i-lucide-copy" label="Copy" title="" size="sm" />
          </Tooltip>
          <Tooltip content="Good answer">
            <IconButton icon="i-lucide-thumbs-up" label="Good answer" title="" size="sm" :pressed="liked" @click="liked = !liked" />
          </Tooltip>
          <Tooltip content="Regenerate" shortcut="⌘R">
            <IconButton icon="i-lucide-rotate-cw" label="Regenerate" title="" size="sm" />
          </Tooltip>
          <Tooltip content="More">
            <IconButton icon="i-lucide-ellipsis" label="More" title="" size="sm" />
          </Tooltip>
        </div>
      </div>
    </section>
  </div>
</template>

<style>
.tipd {
  width: 400px;
  max-width: 100%;
  border-radius: 10px;
  background: #ffffff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  font-size: 13px;
}
.dark .tipd {
  background: #141416;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.tipd__head {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 52px;
  padding: 0 12px 0 16px;
  box-shadow: inset 0 -0.5px 0 0 rgba(0, 0, 0, 0.08);
}
.dark .tipd__head { box-shadow: inset 0 -0.5px 0 0 rgba(255, 255, 255, 0.08); }
.tipd__title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  border-radius: 4px;
  font-weight: 500;
  line-height: 20px;
  text-align: start;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #000;
  cursor: default;
}
.dark .tipd__title { color: #fff; }
.tipd__title:focus-visible { outline: 2px solid rgba(0, 96, 226, 0.7); outline-offset: 2px; }
.tipd__tools { display: flex; flex: none; gap: 6px; }
.tipd__reply { padding: 14px 16px 10px; }
.tipd__text { margin: 0 0 8px; line-height: 20px; color: rgba(0, 0, 0, 0.88); }
.dark .tipd__text { color: rgba(255, 255, 255, 0.9); }
.tipd__actions { display: flex; gap: 2px; margin-inline-start: -4px; }
</style>
