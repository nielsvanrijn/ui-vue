<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useTicker } from '../../../motion'
import DiffTimeline, { type DiffEdit } from './DiffTimeline.vue'

const edits: DiffEdit[] = [
  { at: 6, file: 'app/page.tsx', added: 22, removed: 0, diff: [
    { type: 'add', text: 'import { LandingPage } from "@/components/landing-page";' },
    { type: 'add', text: 'export default function Page() {' },
  ] },
  { at: 14, file: 'components/landing-page.tsx', added: 38, removed: 0, diff: [
    { type: 'add', text: 'export function LandingPage() {' },
    { type: 'add', text: '  return <main className="landing">' },
  ] },
  { at: 30, file: 'components/hero.tsx', added: 44, removed: 0, diff: [
    { type: 'add', text: 'export function Hero({ title }: HeroProps) {' },
    { type: 'add', text: '  return <section className="hero">' },
  ] },
  { at: 46, file: 'components/pricing.tsx', added: 6, removed: 28, diff: [
    { type: 'del', text: 'const PLANS = [{ name: "Starter", price: 9 },' },
    { type: 'del', text: '  { name: "Team", price: 29 }];' },
    { type: 'add', text: 'import { PLANS } from "@/lib/plans";' },
  ] },
  { at: 58, file: 'lib/brand.ts', added: 16, removed: 4, diff: [
    { type: 'del', text: 'export const accent = "#3b82f6";' },
    { type: 'add', text: 'export const accent = "var(--brand-accent)";' },
  ] },
  { at: 70, file: 'components/landing-page.tsx', added: 12, removed: 8, diff: [
    { type: 'del', text: '  <Hero />' },
    { type: 'add', text: '  <Hero title="Ship faster" />' },
    { type: 'add', text: '  <Pricing />' },
  ] },
  { at: 84, file: 'public/hero.png', added: 0, removed: 0, binary: true },
  { at: 98, file: 'app/page.tsx', added: 14, removed: 10, diff: [
    { type: 'del', text: 'export const revalidate = 0;' },
    { type: 'add', text: 'export const revalidate = 3600;' },
  ] },
  { at: 118, file: 'components/hero.tsx', added: 26, removed: 6, diff: [
    { type: 'ctx', text: '  <section className="hero">' },
    { type: 'add', text: '    <h1>{title}</h1>' },
    { type: 'add', text: '    <p className="hero__lead">{lead}</p>' },
  ] },
  { at: 132, file: 'components/pricing.tsx', added: 20, removed: 12, diff: [
    { type: 'del', text: '{PLANS.map((p) => <li>{p.name}</li>)}' },
    { type: 'add', text: '{PLANS.map((p) => <PlanCard key={p.id} plan={p} />)}' },
  ] },
  { at: 152, file: 'components/landing-page.tsx', added: 24, removed: 6, diff: [
    { type: 'add', text: '  <Testimonials />' },
    { type: 'add', text: '  <Faq items={faq} />' },
  ] },
  { at: 162, file: 'components/hero.test.tsx', added: 58, removed: 0, diff: [
    { type: 'add', text: 'it("renders the title", () => {' },
    { type: 'add', text: '  render(<Hero title="Ship faster" />);' },
  ] },
  { at: 188, file: 'components/hero.tsx', added: 6, removed: 9, diff: [
    { type: 'del', text: '<Image src="/hero.png" priority alt="" />' },
    { type: 'add', text: '<Image' },
    { type: 'add', text: '  src="/hero.png" priority alt="Product preview"' },
  ] },
  { at: 200, file: 'lib/brand.ts', added: 4, removed: 11, diff: [
    { type: 'del', text: 'export const legacyColors = {' },
    { type: 'add', text: 'export const colors = tokens.color;' },
  ] },
  { at: 212, file: 'components/hero.test.tsx', added: 28, removed: 0, diff: [
    { type: 'add', text: 'it("loads the hero image eagerly", () => {' },
    { type: 'add', text: '  expect(img).toHaveAttribute("fetchpriority", "high");' },
  ] },
]

const END = 226
const SPEED = 18
const WAIT = 900
const HOLD = 4500
const elapsed = ref(0)
const live = ref(true)

// Replays the run from its first edit at eighteen times real speed, then rests on the result and starts over
const host = ref<HTMLElement>()
const moving = ref(false)
let timer = 0
useTicker(host, (dt) => {
  elapsed.value = Math.min(END, elapsed.value + (dt / 1000) * SPEED)
  if (elapsed.value < END) return
  moving.value = false
  live.value = false
  timer = window.setTimeout(play, HOLD)
}, { active: moving, fps: 10 })
function play() {
  elapsed.value = 0
  live.value = true
  timer = window.setTimeout(() => {
    elapsed.value = edits[0]!.at
    moving.value = true
  }, WAIT)
}
onMounted(play)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div ref="host" class="mx-auto w-full max-w-[580px] py-8">
    <DiffTimeline
      :agent="{ id: 'frontend', name: 'Frontend agent' }"
      context="PR #214"
      :edits="edits"
      :elapsed="elapsed"
      :live="live"
    />
  </div>
</template>
