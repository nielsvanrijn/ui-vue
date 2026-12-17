<script setup lang="ts">
useHead({ titleTemplate: t => (t ? `${t} · ui-vue` : 'ui-vue') })

const credited = collections.filter(c => c.notice)
</script>

<template>
  <UApp>
    <UHeader title="ui-vue" to="/" :ui="{ root: 'bg-(--aui-page)/75' }">
      <template #right>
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
        <SiteTree class="-mx-2.5" />
      </template>
    </UHeader>

    <UMain>
      <UContainer>
        <UPage>
          <template #left>
            <UPageAside>
              <SiteTree class="-mx-2.5" />
            </UPageAside>
          </template>

          <NuxtPage />
        </UPage>
      </UContainer>
    </UMain>

    <USeparator />
    <UFooter :ui="{ root: 'py-6 lg:py-8', container: 'lg:items-start', left: 'lg:max-w-3xl' }">
      <template #left>
        <div class="space-y-3 text-start">
          <CollectionNotice v-for="c in credited" :key="c.id" :collection="c" compact />
          <p class="text-xs text-dimmed">
            Site and own code © 2026 Niels, MIT.
          </p>
        </div>
      </template>
    </UFooter>
  </UApp>
</template>
