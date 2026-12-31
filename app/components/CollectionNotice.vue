<script setup lang="ts">
const props = defineProps<{ collection: Collection, compact?: boolean }>()

// The notice with the first mention of the source turned into a link
const parts = computed(() => {
  const { notice = '', source } = props.collection
  const at = source ? notice.indexOf(source.name) : -1
  return at < 0 || !source
    ? { before: notice, link: undefined, after: '' }
    : { before: notice.slice(0, at), link: source, after: notice.slice(at + source.name.length) }
})
</script>

<template>
  <aside
    v-if="collection.notice"
    :class="compact ? 'text-[11px]/4 text-muted' : 'rounded-xl border border-default bg-default/60 p-4 text-sm/6 text-muted sm:p-5'"
    :aria-label="`Credits for ${collection.name}`"
  >
    <div class="flex gap-3">
      <UIcon v-if="!compact" name="i-lucide-info" class="mt-1 size-4 shrink-0 text-dimmed" />
      <div class="min-w-0" :class="compact ? 'space-y-1' : 'space-y-2'">
        <p>
          <strong v-if="compact" class="font-medium text-default">{{ collection.name }}: </strong>{{ parts.before }}<ULink v-if="parts.link" :to="parts.link.url" target="_blank" rel="noopener" class="font-medium text-highlighted underline underline-offset-2">{{ parts.link.name }}</ULink>{{ parts.after }}
        </p>
        <p v-if="collection.license" class="text-dimmed" :class="!compact && 'text-xs'">
          Portions {{ collection.license.holder }}, {{ collection.license.name }}<template v-if="collection.licenseUrl">
            · <ULink :to="collection.licenseUrl" target="_blank" rel="noopener" class="underline underline-offset-2 hover:text-default">licence</ULink>
          </template><template v-if="collection.source?.repo">
            · <ULink :to="collection.source.repo" target="_blank" rel="noopener" class="underline underline-offset-2 hover:text-default">original repository</ULink>
          </template>
        </p>
      </div>
    </div>
  </aside>
</template>
