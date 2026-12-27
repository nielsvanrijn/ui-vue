<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import SandDustOpus1 from './SandDustOpus1.vue'

const deleted = ref(false)
const flow = ref(40)
const message = useTemplateRef<InstanceType<typeof SandDustOpus1>>('message')
const button = useTemplateRef<InstanceType<typeof SandDustOpus1>>('button')

function remove() {
  deleted.value = true
  message.value?.trigger(undefined, { preset: 'dissolve' })
}

function undo() {
  deleted.value = false
  message.value?.trigger(undefined, { preset: 'restore' })
}

function dustOff() {
  button.value?.trigger()
}
</script>

<template>
  <div class="flex flex-col items-center gap-20 pb-20 min-[861px]:flex-row min-[861px]:justify-center min-[861px]:gap-36 min-[861px]:pb-0">
    <div class="relative">
      <SandDustOpus1 ref="message">
        <div class="w-54 rounded-xl border border-default bg-elevated/50 p-4 min-[641px]:w-72">
          <div class="flex items-center gap-3">
            <UAvatar icon="i-lucide-sailboat" size="md" />
            <div class="min-w-0">
              <div class="text-sm font-medium text-highlighted">
                Noor Haddad
              </div>
              <div class="text-xs text-muted">
                Yesterday, 18:42
              </div>
            </div>
          </div>
          <p class="mt-3 text-sm text-default">
            The dunes were worth every step. Sending you the photos tonight!
          </p>
          <div class="mt-4 flex justify-end gap-2">
            <UButton label="Reply" size="sm" color="neutral" variant="ghost" />
            <UButton label="Delete" icon="i-lucide-trash-2" size="sm" color="error" variant="soft" @click="remove" />
          </div>
        </div>
      </SandDustOpus1>
      <Transition enter-active-class="transition-opacity duration-300 delay-1600" enter-from-class="opacity-0" leave-active-class="transition-opacity duration-150" leave-to-class="opacity-0">
        <div v-if="deleted" class="absolute inset-0 z-20 flex items-center justify-center gap-3 text-sm text-muted">
          Message deleted
          <UButton label="Undo" icon="i-lucide-undo-2" size="sm" color="neutral" variant="outline" @click="undo" />
        </div>
      </Transition>
    </div>

    <div class="flex flex-col items-center gap-18">
      <SandDustOpus1 ref="button" preset="gust">
        <UButton label="Dust off" icon="i-lucide-wind" color="neutral" variant="outline" @click="dustOff" />
      </SandDustOpus1>

      <SandDustOpus1 :pour="flow / 100">
        <div class="w-46 rounded-xl border border-default bg-elevated/50 p-4 min-[641px]:w-56">
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-2 text-sm font-medium text-highlighted">
              <UIcon name="i-lucide-hourglass" class="size-4 text-muted" />
              Hourglass
            </span>
            <span class="text-xs tabular-nums text-muted">{{ flow }}%</span>
          </div>
          <USlider v-model="flow" :step="5" size="sm" color="neutral" class="mt-4" aria-label="Pour" />
        </div>
      </SandDustOpus1>
    </div>
  </div>
</template>
