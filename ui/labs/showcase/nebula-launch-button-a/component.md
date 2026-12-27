# Launch button · A

A deploy button for async work. While the job runs, gas and stars fall into the button, the nebula round it thickens and the rim fills with the progress. Success goes supernova; a failure leaves a red rim and lets the gas thin out.

```vue
<script setup lang="ts">
async function deploy(report) {
  report(0.1, 'Building')
  await build()
  report(0.6, 'Shifting traffic')
  await shift()
}
</script>

<NebulaLaunchButtonA label="Deploy" done-label="Live" :action="deploy" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `action` | – | `(report) => Promise`. Resolve to launch, reject to fail; `report(progress, step?)` takes 0–1 and an optional label |
| `label`, `runningLabel`, `doneLabel`, `errorLabel` | `Deploy`, `Deploying`, `Live`, `Failed, try again` | |
| `icon`, `doneIcon`, `errorIcon` | rocket, check, retry | |
| `minDuration` | `1700` | Shortest run in ms, so the first swirl reaches the button before it blows |
| `resetAfter` | `4000` | Back to idle after this many ms; `0` keeps the state until `reset()` |
| `color` | violet, rose, teal, gold | Any CSS colour for the gas |
| `intensity` | `1.3` | Brightness of the gas, 0–2 |
| `spread` | `170` | Room in px round the button for the supernova |
| `disabled` | `false` | |

Emits `start`, `done` (with the result) and `error` (with the reason). Exposes `launch()`, `reset()` and `status`. `reset()` doesn't stop the action, but its result is ignored.

## How the effect is used

- `collapse` on start and again every 2.1 s until 70 % progress, so nothing still falls in when it blows. `drift` rises with the progress.
- `supernova` from the middle of the button on success.
- The button sits above the canvas, so its label stays readable.
- Steps and results are announced politely, and the button keeps focus while it runs.
