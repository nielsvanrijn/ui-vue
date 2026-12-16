<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import DiffTimeline, { type DiffEdit } from './DiffTimeline.vue'

const edits: DiffEdit[] = [
  { at: 8, file: 'app/page.tsx', added: 22, removed: 0, diff: [
    { type: 'ctx', text: 'export default function Page() {' },
    { type: 'add', text: '  return (' },
    { type: 'add', text: '    <main className="flex flex-col">' },
    { type: 'add', text: '      <Hero />' },
    { type: 'add', text: '      <LandingPage />' },
  ] },
  { at: 20, file: 'components/landing-page.tsx', added: 38, removed: 0, diff: [
    { type: 'add', text: 'export function LandingPage() {' },
    { type: 'add', text: '  const features = useFeatures()' },
    { type: 'add', text: '  return <section className="grid gap-8">' },
  ] },
  { at: 36, file: 'components/hero.tsx', added: 44, removed: 0, diff: [
    { type: 'add', text: 'export function Hero() {' },
    { type: 'add', text: '  return <header className="py-24">' },
    { type: 'add', text: '    <h1>Ship faster with agents</h1>' },
  ] },
  { at: 52, file: 'components/pricing.tsx', added: 6, removed: 28, diff: [
    { type: 'del', text: 'const plans = legacyPlans.map(toCard)' },
    { type: 'del', text: '<PlanTable plans={plans} columns={4} />' },
    { type: 'add', text: '<PlanGrid plans={plans} />' },
  ] },
  { at: 66, file: 'lib/brand.ts', added: 16, removed: 4, diff: [
    { type: 'del', text: 'export const accent = "#2563eb"' },
    { type: 'add', text: 'export const accent = "oklch(0.62 0.19 259)"' },
    { type: 'add', text: 'export const radius = 14' },
  ] },
  { at: 76, file: 'components/landing-page.tsx', added: 12, removed: 8, diff: [
    { type: 'del', text: '  <Features items={features} />' },
    { type: 'add', text: '  <Features items={features} columns={3} />' },
  ] },
  { at: 86, file: 'public/hero.png', added: 0, removed: 0, binary: true },
  { at: 100, file: 'app/page.tsx', added: 14, removed: 10, diff: [
    { type: 'del', text: '      <LandingPage />' },
    { type: 'add', text: '      <LandingPage features={features} />' },
    { type: 'add', text: '      <Pricing />' },
  ] },
  { at: 118, file: 'components/hero.tsx', added: 26, removed: 6, diff: [
    { type: 'del', text: '    <img src="/hero.jpg" />' },
    { type: 'add', text: '    <Image src="/hero.png" priority />' },
  ] },
  { at: 140, file: 'components/pricing.tsx', added: 20, removed: 12, diff: [
    { type: 'del', text: '  price={plan.monthly}' },
    { type: 'add', text: '  price={yearly ? plan.yearly : plan.monthly}' },
    { type: 'add', text: '  <BillingToggle value={yearly} />' },
  ] },
  { at: 154, file: 'components/landing-page.tsx', added: 24, removed: 6, diff: [
    { type: 'add', text: '  <Testimonials />' },
    { type: 'add', text: '  <Faq items={faq} />' },
  ] },
  { at: 166, file: 'components/hero.test.tsx', added: 58, removed: 0, diff: [
    { type: 'add', text: 'describe("Hero", () => {' },
    { type: 'add', text: '  it("renders the headline", () => {' },
    { type: 'add', text: '    render(<Hero />)' },
  ] },
  { at: 186, file: 'components/hero.tsx', added: 6, removed: 9, diff: [
    { type: 'del', text: '  const [loaded, setLoaded] = useState(false)' },
    { type: 'add', text: '  const loaded = useImageLoaded(src)' },
  ] },
  { at: 198, file: 'lib/brand.ts', added: 4, removed: 11, diff: [
    { type: 'del', text: 'export const legacyColors = { … }' },
    { type: 'add', text: 'export { colors } from "./tokens"' },
  ] },
  { at: 222, file: 'components/hero.test.tsx', added: 28, removed: 0, diff: [
    { type: 'add', text: '  it("loads the image eagerly", () => {' },
    { type: 'add', text: '    expect(img).toHaveAttribute("fetchpriority", "high")' },
  ] },
]

const END = 226
const SPEED = 20
const elapsed = ref(0)
const live = ref(true)

// Replays the run at about twenty times real speed
let raf = 0
let start = 0
function tick(t: number) {
  if (!start) start = t
  elapsed.value = Math.min(END, ((t - start) / 1000) * SPEED)
  if (elapsed.value < END) raf = requestAnimationFrame(tick)
  else live.value = false
}
function play() {
  cancelAnimationFrame(raf)
  start = 0
  elapsed.value = 0
  live.value = true
  raf = requestAnimationFrame(tick)
}
onMounted(play)
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <div class="mx-auto grid w-full max-w-[580px] gap-3 py-8">
    <DiffTimeline
      :agent="{ id: 'frontend', name: 'Frontend agent' }"
      context="PR #214"
      :edits="edits"
      :elapsed="elapsed"
      :live="live"
    />
    <div class="flex h-8 justify-center">
      <UButton v-if="!live" label="Replay" icon="i-lucide-rotate-ccw" color="neutral" variant="ghost" size="sm" @click="play" />
    </div>
  </div>
</template>
