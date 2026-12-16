<script setup lang="ts">
import CodeBlock from './CodeBlock.vue'

const config = `import { defineAgent } from "@acme/agents";

export const reviewer = defineAgent({
  name: "Code reviewer",
  model: "claude-opus",
  tools: ["github", "linear"],
  // Ask before anything leaves the repo
  approval: { required: true, timeout: "2h" },
  maxSteps: 24,
});`

const install = `npm install @acme/agents
npx acme run reviewer --watch`
</script>

<template>
  <div class="mx-auto grid w-full max-w-[480px] gap-3 py-8">
    <CodeBlock language="ts" filename="agents/reviewer.ts" show-line-numbers :highlight-lines="[8, 9]" :code="config" />
    <CodeBlock language="bash" :code="install" />
  </div>
</template>
