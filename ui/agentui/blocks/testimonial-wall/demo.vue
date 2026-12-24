<script setup lang="ts">
import { man32, man46, man75, woman26, woman44, woman6 } from '../../portraits'
import TestimonialWall, { type Testimonial } from './TestimonialWall.vue'

// In column order: the wall deals them 1, 2, 3, 1, 2, 3 …
const items: Testimonial[] = [
  { quote: 'We replaced three half-finished internal kits with it in a sprint. Our product finally looks like one product.', name: 'Lena Hartmann', role: 'Design Lead', company: 'Fieldnote', avatar: woman6, rating: 5 },
  { quote: 'The motion is the part nobody notices – which is exactly the point.', name: 'Jonas Weber', role: 'Staff Engineer', company: 'Ledgerline', avatar: man32, verified: true },
  { quote: 'I opened the date range picker expecting to fix the keyboard handling. There was nothing to fix. Focus, arrows, Escape, screen reader labels – all there, and it still felt light.', name: 'Priya Raman', role: 'Frontend Engineer', company: 'Tidepool Health', verified: true },
  { quote: 'Copy, paste, ship. Then actually read the code and learn something.', name: 'Mara Lindqvist', role: 'Product Designer', company: 'Kitewise', avatar: woman26, rating: 5 },
  { quote: 'Our designers stopped redlining spacing in reviews. The defaults are calm and consistent, and dark mode just works without a second pass.', name: 'Daniel Okafor', role: 'Head of Design', company: 'Northpeak' },
  { quote: 'Every component is one file with no dependencies. Our bundle audit took five minutes.', name: 'Noah Fischer', role: 'Tech Lead', company: 'Parcelwise', avatar: man46, verified: true },
  { quote: 'It feels like it was built by people who care about the last 5%.', name: 'Camille Roux', role: 'Design Engineer', company: 'Sundial', rating: 5 },
  { quote: 'We shipped a new onboarding flow in two days. The dropzone and the command menu alone saved us a week of polish – the empty states and the little transitions were already better than what we had planned.', name: 'Sofia Marino', role: 'Product Manager', company: 'Brightloop', avatar: woman44, verified: true },
  { quote: 'Finally a library that doesn\'t look like every other AI-generated dashboard.', name: 'Elif Demir', role: 'Brand Designer', company: 'Harbor Studio', rating: 5 },
  { quote: 'The phone layouts are the real surprise. Everything holds up at 320 pixels, which I can\'t say about our own app.', name: 'Theo Brandt', role: 'Mobile Engineer', company: 'Copperleaf', avatar: man75 },
  { quote: 'Accessible by default, without me having to argue for it in planning.', name: 'Marcus Lee', role: 'Accessibility Lead', company: 'Quillstack', verified: true },
  { quote: 'I use it as a reference as much as a library. When a junior asks how a height animation should feel, I just send them the source.', name: 'Hana Sato', role: 'Principal Designer', company: 'Plainview', rating: 5 },
]
</script>

<template>
  <div class="mx-auto grid w-full max-w-[1000px] gap-6">
    <header class="grid justify-items-center gap-1.5 px-4 text-center max-[760px]:px-12">
      <p class="text-[10px] font-medium uppercase leading-4 tracking-[0.5px] text-black/45 dark:text-white/45">
        Testimonials
      </p>
      <h2 class="text-2xl font-medium leading-8 tracking-[-0.24px] text-balance text-highlighted max-[760px]:text-[22px] max-[760px]:leading-7">
        Loved by product teams
      </h2>
    </header>
    <TestimonialWall :items="items" label="What product teams say" class="[--twl-height:580px] max-[760px]:[--twl-height:540px]" />
  </div>
</template>
