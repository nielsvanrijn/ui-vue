<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import DistortionWave from './DistortionWave.vue'
import type { PaletteName, WaveType } from './model'

const TYPES: { value: WaveType, label: string }[] = [
  { value: 'vertical', label: 'Vertical' },
  { value: 'horizontal', label: 'Horizontal' },
  { value: 'center', label: 'Center' },
]
const PALETTES: { value: PaletteName, dot: string }[] = [
  { value: 'colorful', dot: 'conic-gradient(#ff5f8f, #ffb03a, #5fd38a, #4f9dff, #b06bff, #ff5f8f)' },
  { value: 'green', dot: '#34c77b' },
  { value: 'ocean', dot: '#3b9dff' },
  { value: 'sunset', dot: 'linear-gradient(135deg, #ffb03a, #ff5470)' },
  { value: 'mono', dot: '#9a9aa2' },
]
const TRIP = [
  { label: 'Berths', value: '61 and 62, quiet coach' },
  { label: 'Luggage', value: 'Two bags, one bicycle' },
  { label: 'Paid with', value: 'Travel balance' },
]
const DAYS = [
  { day: 'Tuesday', note: 'Three things, one of them long', items: [['09:30', 'Review the export queue'], ['13:00', 'Lunch with Ilse'], ['15:15', 'Write the release notes']] },
  { day: 'Wednesday', note: 'A quiet one', items: [['10:00', 'Interview, second round'], ['16:30', 'Pick up the bicycle']] },
]

const type = ref<WaveType>('vertical')
const palette = ref<PaletteName>('colorful')
const revealed = ref(false)
const button = useTemplateRef<HTMLElement>('button')
const handle = useTemplateRef<HTMLElement>('handle')
const avatar = useTemplateRef<HTMLElement>('avatar')
const source = computed(() => ({ vertical: button.value, horizontal: handle.value, center: avatar.value })[type.value])

function pick(next: WaveType) {
  revealed.value = false
  type.value = next
}
</script>

<template>
  <div class="stage-bleed flex min-h-(--stage-h-p) flex-col min-[641px]:min-h-(--stage-h)">
    <div class="flex flex-1 items-center justify-center px-4 pt-10 pb-8">
      <DistortionWave
        :key="type"
        :type="type"
        :palette="palette"
        :revealed="revealed"
        :source="source"
        class="h-122 w-80 overflow-hidden rounded-3xl bg-default text-left shadow-xl shadow-black/10 ring ring-default min-[641px]:w-92 dark:bg-[#1c1c1f] dark:shadow-black/40"
      >
        <template v-if="type === 'vertical'">
          <div class="flex h-full flex-col bg-default p-6 dark:bg-[#1c1c1f]">
            <p class="text-sm text-muted">
              Night train, Friday 14 May
            </p>
            <h3 class="mt-1 text-2xl font-semibold tracking-tight text-highlighted">
              Utrecht to Vienna
            </h3>
            <div class="mt-7 flex items-center gap-3 text-highlighted tabular-nums">
              <span class="text-lg font-medium">19:42</span>
              <span class="h-px flex-1 bg-accented" />
              <UIcon name="i-lucide-moon" class="size-4.5 text-muted" />
              <span class="h-px flex-1 bg-accented" />
              <span class="text-lg font-medium">08:15</span>
            </div>
            <dl class="mt-7 divide-y divide-default text-sm">
              <div v-for="row in TRIP" :key="row.label" class="flex justify-between gap-4 py-3">
                <dt class="text-muted">
                  {{ row.label }}
                </dt>
                <dd class="text-highlighted">
                  {{ row.value }}
                </dd>
              </div>
              <div class="flex justify-between gap-4 py-3 font-medium text-highlighted">
                <dt>Total</dt>
                <dd class="tabular-nums">
                  €148.00
                </dd>
              </div>
            </dl>
          </div>
        </template>
        <div v-else-if="type === 'horizontal'" class="h-full bg-default p-6 pl-10 dark:bg-[#1c1c1f]">
          <h3 class="text-2xl font-semibold tracking-tight text-highlighted">
            {{ DAYS[0]!.day }}
          </h3>
          <p class="mt-1 text-sm text-muted">
            {{ DAYS[0]!.note }}
          </p>
          <ul class="mt-7 space-y-3">
            <li v-for="[time, what] in DAYS[0]!.items" :key="time" class="rounded-xl bg-elevated/60 px-4 py-3 text-sm">
              <span class="block text-muted tabular-nums">{{ time }}</span>
              <span class="mt-0.5 block font-medium text-highlighted">{{ what }}</span>
            </li>
          </ul>
        </div>
        <div v-else class="flex h-full flex-col items-center bg-default px-6 pt-52 text-center dark:bg-[#1c1c1f]">
          <h3 class="text-xl font-semibold text-highlighted">
            Noor wants to join
          </h3>
          <p class="mt-2 max-w-60 text-sm/6 text-pretty text-muted">
            They asked for access to the workspace Harbour, as an editor.
          </p>
        </div>

        <template #revealed>
          <div v-if="type === 'vertical'" class="flex h-full flex-col bg-default p-6 dark:bg-[#1c1c1f]">
            <span class="grid size-12 place-items-center rounded-full bg-success/15 text-success">
              <UIcon name="i-lucide-check" class="size-6 [--icon-stroke:2.5]" />
            </span>
            <h3 class="mt-5 text-2xl font-semibold tracking-tight text-highlighted">
              You're on board
            </h3>
            <p class="mt-2 text-sm/6 text-pretty text-muted">
              Two beds from Utrecht to Vienna are yours. Breakfast comes an hour before arrival.
            </p>
            <div class="mt-7 rounded-2xl bg-elevated/60 p-5">
              <p class="text-sm text-muted">
                Booking code
              </p>
              <p class="mt-1 font-mono text-2xl tracking-widest text-highlighted">
                NT 7K4Q
              </p>
              <p class="mt-4 text-sm text-toned">
                Platform 7, coach 26
              </p>
            </div>
          </div>
          <div v-else-if="type === 'horizontal'" class="h-full bg-default p-6 pl-10 dark:bg-[#1c1c1f]">
            <h3 class="text-2xl font-semibold tracking-tight text-highlighted">
              {{ DAYS[1]!.day }}
            </h3>
            <p class="mt-1 text-sm text-muted">
              {{ DAYS[1]!.note }}
            </p>
            <ul class="mt-7 space-y-3">
              <li v-for="[time, what] in DAYS[1]!.items" :key="time" class="rounded-xl bg-elevated/60 px-4 py-3 text-sm">
                <span class="block text-muted tabular-nums">{{ time }}</span>
                <span class="mt-0.5 block font-medium text-highlighted">{{ what }}</span>
              </li>
            </ul>
          </div>
          <div v-else class="flex h-full flex-col items-center bg-default px-6 pt-52 text-center dark:bg-[#1c1c1f]">
            <h3 class="text-xl font-semibold text-highlighted">
              Noor is in
            </h3>
            <p class="mt-2 max-w-60 text-sm/6 text-pretty text-muted">
              They can edit everything in Harbour from now on.
            </p>
          </div>
        </template>

        <template #overlay>
          <button
            v-if="type === 'horizontal'"
            ref="handle"
            type="button"
            class="group absolute inset-y-0 left-0 grid w-8 cursor-pointer place-items-center outline-none"
            :aria-label="revealed ? 'Back to Tuesday' : 'Go to Wednesday'"
            @click="revealed = !revealed"
          >
            <span class="h-20 w-1.5 rounded-full bg-accented transition-colors group-hover:bg-inverted group-focus-visible:bg-inverted" />
          </button>
          <span v-if="type === 'center'" ref="avatar" class="absolute top-22 left-1/2 grid size-20 -translate-x-1/2 place-items-center rounded-full text-2xl font-medium transition-colors duration-500" :class="revealed ? 'bg-success text-inverted' : 'bg-elevated text-toned'">
            <UIcon v-if="revealed" name="i-lucide-check" class="size-9 [--icon-stroke:2.5]" />
            <template v-else>NB</template>
          </span>
          <div v-if="type !== 'horizontal'" ref="button" class="absolute inset-x-6 bottom-6">
            <UButton
              :label="revealed ? 'Back' : type === 'center' ? 'Let them in' : 'Confirm booking'"
              color="neutral"
              size="xl"
              block
              class="rounded-full"
              :variant="revealed ? 'soft' : 'solid'"
              @click="revealed = !revealed"
            />
          </div>
        </template>
      </DistortionWave>
    </div>

    <div class="flex flex-wrap items-center justify-center gap-x-8 gap-y-4 px-4 pb-8">
      <div class="flex items-center gap-2" role="group" aria-label="Type">
        <UButton
          v-for="t in TYPES"
          :key="t.value"
          :label="t.label"
          size="sm"
          color="neutral"
          :variant="t.value === type ? 'solid' : 'outline'"
          :aria-pressed="t.value === type"
          @click="pick(t.value)"
        />
      </div>
      <div class="flex items-center gap-1" role="group" aria-label="Palette">
        <button
          v-for="p in PALETTES"
          :key="p.value"
          type="button"
          class="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inverted"
          :aria-label="p.value"
          :aria-pressed="palette === p.value"
          @click="palette = p.value"
        >
          <span class="size-4.5 rounded-full outline-offset-2 outline-inverted" :class="palette === p.value && 'outline-2'" :style="{ background: p.dot }" />
        </button>
      </div>
    </div>
  </div>
</template>
