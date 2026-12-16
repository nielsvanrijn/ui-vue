<script setup lang="ts">
import StepperChoices from './StepperChoices.vue'
import StepperField from './StepperField.vue'
import StepperForm from './StepperForm.vue'
import StepperInput from './StepperInput.vue'
import StepperReview from './StepperReview.vue'
import StepperSuccess from './StepperSuccess.vue'
import StepperTags from './StepperTags.vue'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { slugify, type Step, type StepperChoice } from './stepper'

interface Values {
  name: string
  slug: string
  invites: string[]
  plan: string
}

const plans: StepperChoice[] = [
  { value: 'free', title: 'Free', aside: '$0', description: 'Up to 3 members and 5 projects' },
  { value: 'pro', title: 'Pro', badge: 'Popular', aside: '$12 / seat', description: 'Unlimited projects, guests and history' },
  { value: 'business', title: 'Business', aside: '$24 / seat', description: 'SSO, audit log and priority support' },
]

const steps: Step<Values>[] = [
  {
    id: 'workspace',
    title: 'Workspace',
    heading: 'Name your workspace',
    description: 'This is where your team\'s projects live.',
    validate: v => ({
      name: v.name.trim() ? undefined : 'Give your workspace a name',
      slug: v.slug.length < 3 ? 'Use at least 3 characters' : /^[a-z0-9-]+$/.test(v.slug) ? undefined : 'Only lowercase letters, numbers and dashes',
    }),
  },
  { id: 'team', title: 'Team', heading: 'Invite your teammates', description: 'They\'ll get an email with a link to join.' },
  { id: 'plan', title: 'Plan', heading: 'Pick a plan', description: 'Every plan starts with a 14-day trial.' },
  { id: 'review', title: 'Review', heading: 'Review and create', description: 'Everything can be changed later in settings.' },
]

const initialValues: Values = { name: '', slug: '', invites: [], plan: 'pro' }

// Types the workspace name once, until the user takes over
const form = ref<{ setValues: (patch: Partial<Values>) => void }>()
const demoName = 'Northwind Studio'
let timer: ReturnType<typeof setTimeout> | undefined
function stop() {
  clearTimeout(timer)
  timer = undefined
}
function type(n = 1, delay = 150) {
  timer = setTimeout(() => {
    const name = demoName.slice(0, n)
    form.value?.setValues({ name, slug: slugify(name) })
    if (n < demoName.length) type(n + 1, 75)
  }, delay)
}
onMounted(() => type())
onBeforeUnmount(stop)

const create = () => new Promise<void>(resolve => setTimeout(resolve, 1100))

const planOf = (v: string) => plans.find(p => p.value === v)!
const invites = (n: number) => `${n} ${n === 1 ? 'invite' : 'invites'}`
</script>

<template>
  <div class="mx-auto flex max-w-[480px] justify-center">
    <StepperForm ref="form" :steps="steps" :initial-values="initialValues" submit-label="Create workspace" :on-complete="create">
      <template #workspace="{ values, setValues }">
        <StepperField name="name" label="Workspace name">
          <StepperInput
            :model-value="values.name"
            placeholder="Acme Inc."
            autocomplete="organization"
            @update:model-value="(name: string) => (stop(), setValues({ name, slug: slugify(name) }))"
          />
        </StepperField>
        <StepperField name="slug" label="Workspace URL" hint="Lowercase letters, numbers and dashes">
          <StepperInput
            prefix="affect.app/"
            :model-value="values.slug"
            placeholder="acme"
            @update:model-value="(slug: string) => (stop(), setValues({ slug: slug.toLowerCase() }))"
          />
        </StepperField>
      </template>

      <template #team="{ values, setValues }">
        <StepperField name="invites" label="Email addresses" hint="Press Enter or comma to add" optional>
          <StepperTags :model-value="values.invites" :max="10" @update:model-value="(invites: string[]) => setValues({ invites })" />
        </StepperField>
      </template>

      <template #plan="{ values, setValues }">
        <StepperChoices label="Plan" :options="plans" :model-value="values.plan" @update:model-value="(plan?: string) => plan && setValues({ plan })" />
      </template>

      <template #review="{ values, goTo }">
        <StepperReview
          :on-edit="goTo"
          :rows="[
            { label: 'Workspace', value: values.name, detail: `affect.app/${values.slug}`, step: 'workspace' },
            { label: 'Teammates', value: values.invites.length ? invites(values.invites.length) : 'Just you for now', detail: values.invites.join(', ') || undefined, step: 'team' },
            { label: 'Plan', value: planOf(values.plan).title, aside: planOf(values.plan).aside, step: 'plan' },
          ]"
        />
      </template>

      <template #success="{ values, reset }">
        <StepperSuccess :heading="`${values.name} is ready`" :description="`${values.invites.length ? `${invites(values.invites.length)} ${values.invites.length === 1 ? 'is' : 'are'} on the way. ` : ''}Your trial runs for 14 days.`">
          <button type="button" class="stp-btn inline-flex h-7 items-center rounded-md px-2.5 font-medium outline-none" @click="stop(); reset(); type()">
            Start over
          </button>
        </StepperSuccess>
      </template>
    </StepperForm>
  </div>
</template>
