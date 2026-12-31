<script setup lang="ts">
useHead({ titleTemplate: t => (t ? `${t} · ui-vue` : 'ui-vue') })

const credited = collections.filter(c => c.notice)
</script>

<template>
  <UApp>
    <!-- The original's breakpoints: sidebar from 861px, page margins 28px above 640px and 16px below -->
    <UHeader
      title="ui-vue"
      to="/"
      :ui="{
        root: 'bg-(--aui-page)/75',
        container: 'max-w-[1736px] px-4 sm:px-4 min-[641px]:px-7 lg:px-7',
        toggle: 'min-[861px]:hidden',
        content: 'min-[861px]:hidden',
        overlay: 'min-[861px]:hidden',
        header: 'px-4 sm:px-4 min-[641px]:px-7',
        body: 'p-4 pt-0 sm:p-4 sm:pt-0 min-[641px]:px-7 scroll-pt-16',
      }"
    >
      <template #right>
        <SearchButton />
        <UColorModeButton />
        <UButton
          icon="i-lucide-github"
          color="neutral"
          variant="ghost"
          :to="REPO_URL"
          target="_blank"
          aria-label="GitHub"
        />
      </template>

      <template #body>
        <SiteTree class="-mx-2.5 [--stn-bg:var(--ui-bg)]" />
      </template>
    </UHeader>

    <UMain>
      <!-- Sidebar 256px plus a 1px rule; the content column keeps 28px left and 37px right like the original -->
      <div class="mx-auto max-w-[1736px] min-[861px]:grid min-[861px]:grid-cols-[257px_minmax(0,1fr)]">
        <aside class="sticky top-(--ui-header-height) hidden self-start h-[calc(100vh-var(--ui-header-height))] overflow-y-auto border-e border-default px-4 pb-8 scroll-pt-16 min-[861px]:block">
          <SiteTree class="-mx-2.5" />
        </aside>
        <div class="min-w-0 px-4 min-[641px]:px-7 min-[861px]:pe-[37px]">
          <NuxtPage />
        </div>
      </div>
    </UMain>

    <USeparator />
    <UFooter :ui="{ root: 'py-5', container: 'block max-w-[1736px] px-4 py-0 sm:px-4 min-[641px]:px-7 lg:block lg:px-7 lg:py-0', left: 'mt-0 block' }">
      <template #left>
        <div class="grid gap-x-8 gap-y-4 text-start md:grid-cols-2 xl:grid-cols-4">
          <CollectionNotice v-for="c in credited" :key="c.id" :collection="c" compact />
        </div>
        <p class="mt-4 text-[11px]/4 text-dimmed">
          Site and own code © 2026 Niels, MIT.
        </p>
      </template>
    </UFooter>
  </UApp>
</template>
