<script setup lang="ts">
import ResizableHandle from './ResizableHandle.vue'
import ResizablePanel from './ResizablePanel.vue'
import ResizablePanelGroup from './ResizablePanelGroup.vue'

const runs = [
  { title: 'Summarize churn interviews', status: 'running', meta: 'Running · 1m 12s' },
  { title: 'Draft Q3 pricing memo', status: 'done', meta: 'Done · 3m 40s' },
  { title: 'Tag 214 support tickets', status: 'done', meta: 'Done · 58s' },
  { title: 'Sync invoices to billing-api', status: 'failed', meta: 'Failed · 12s' },
  { title: 'Weekly usage report', status: 'done', meta: 'Done · 4m 05s' },
] as const
const log = [
  ['14:02:07', 'Read 18 interview notes from /research/churn'],
  ['14:02:19', 'Grouped quotes into 5 themes'],
  ['14:02:44', 'Asked billing-api for plan changes in Q3'],
  ['14:03:01', 'Writing the summary …'],
]
</script>

<template>
  <div class="rszd grid min-h-[400px] place-items-center">
    <section class="rszd-card h-[340px] w-full max-w-[580px] overflow-hidden">
      <ResizablePanelGroup direction="horizontal">
        <ResizablePanel :default-size="34" :min-size="22" :max-size="55" collapsible>
          <div class="rszd-head">
            <span class="rszd-eyebrow">Runs</span>
            <span class="rszd-muted text-xs">{{ runs.length }}</span>
          </div>
          <ul class="m-0 grid list-none gap-0.5 px-1.5 pb-1.5">
            <li v-for="(run, i) in runs" :key="run.title" class="rszd-run" :data-current="i === 0 || undefined">
              <span v-if="run.status === 'running'" class="rszd-spin" aria-hidden="true" />
              <span v-else class="rszd-dot" :data-failed="run.status === 'failed' || undefined" aria-hidden="true" />
              <span class="grid min-w-0 flex-1">
                <span class="truncate">{{ run.title }}</span>
                <span class="rszd-muted truncate text-xs">{{ run.meta }}</span>
              </span>
            </li>
          </ul>
        </ResizablePanel>
        <ResizableHandle with-handle aria-label="Resize the runs list" />
        <ResizablePanel :default-size="66" :min-size="40">
          <ResizablePanelGroup direction="vertical">
            <ResizablePanel :default-size="62" :min-size="30">
              <div class="rszd-head">
                <span class="rszd-eyebrow">Output</span>
              </div>
              <div class="px-3.5 pb-3.5">
                <p class="rszd-strong m-0 font-medium">
                  Summarize churn interviews
                </p>
                <p class="rszd-text mt-1 mb-0">
                  Most customers who left in Q3 did so within two weeks of a price change. Five themes came up again and again: surprise overage fees, unclear credit packs, missing annual discounts, slow support replies and seats they no longer used.
                </p>
              </div>
            </ResizablePanel>
            <ResizableHandle aria-label="Resize the log" />
            <ResizablePanel :default-size="38" :min-size="15" collapsible>
              <div class="rszd-head">
                <span class="rszd-eyebrow">Log</span>
              </div>
              <ol class="rszd-log">
                <li v-for="[time, line] in log" :key="time" class="flex min-w-0 gap-2.5">
                  <span class="rszd-time shrink-0">{{ time }}</span>
                  <span class="rszd-text min-w-0 truncate">{{ line }}</span>
                </li>
              </ol>
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
      </ResizablePanelGroup>
    </section>
  </div>
</template>

<style>
.rszd { font-size: 13px; line-height: 20px; }
.rszd-card {
  border-radius: 10px;
  background: #fff;
  color: rgba(0, 0, 0, 0.88);
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.rszd-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 36px; padding: 0 14px; }
.rszd-eyebrow { font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.05em; text-transform: uppercase; color: rgba(0, 0, 0, 0.61); }
.rszd-muted { color: rgba(0, 0, 0, 0.45); }
.rszd-strong { color: #000; }
.rszd-text { color: rgba(0, 0, 0, 0.61); }
.rszd-run { display: flex; align-items: center; gap: 10px; height: 48px; padding: 0 8px; border-radius: 6px; }
.rszd-run[data-current] { background: rgba(0, 0, 0, 0.043); }
.rszd-dot { flex: none; width: 10px; height: 10px; border: 1px solid rgba(0, 0, 0, 0.3); border-radius: 50%; background: rgba(0, 0, 0, 0.3); }
.rszd-dot[data-failed] { background: transparent; border-color: #e5484d; }
.rszd-spin {
  flex: none;
  width: 10px;
  height: 10px;
  border: 1px solid rgba(0, 96, 226, 0.25);
  border-top-color: rgba(0, 96, 226, 0.85);
  border-radius: 50%;
  animation: rszd-spin 0.9s linear infinite;
}
.rszd-log { display: grid; gap: 2px; margin: 0; padding: 0 14px 14px; list-style: none; font: 11.5px/18px ui-monospace, "SF Mono", Menlo, monospace; }
.rszd-time { color: rgba(0, 0, 0, 0.35); }
@keyframes rszd-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .rszd-spin { animation-duration: 2.4s; } }

.dark .rszd-card { background: #141416; color: rgba(255, 255, 255, 0.9); box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4); }
.dark .rszd-eyebrow, .dark .rszd-text { color: rgba(255, 255, 255, 0.62); }
.dark .rszd-muted { color: rgba(255, 255, 255, 0.46); }
.dark .rszd-strong { color: #fff; }
.dark .rszd-run[data-current] { background: rgba(255, 255, 255, 0.06); }
.dark .rszd-dot { background: rgba(255, 255, 255, 0.3); border-color: rgba(255, 255, 255, 0.3); }
.dark .rszd-dot[data-failed] { background: transparent; border-color: #ff6369; }
.dark .rszd-spin { border-color: rgba(77, 141, 255, 0.3); border-top-color: rgba(77, 141, 255, 0.9); }
.dark .rszd-time { color: rgba(255, 255, 255, 0.36); }
</style>
