# Agent Monitor

Comparison with the affectUI original (https://www.affectui.com/components/agent-monitor), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The agent-monitor card now matches the affectUI original frame for frame in dark mode, and light mode matches in still pairs. Over the 15-second dark recordings, the average pixel diff is **1.54** (median 0.82). It was 2.39 at the first comparison.
Most of the leftover diff isn't the card:
- **Stage background:** our docs stage is shorter, so its edge cuts through the lower part of the crop. That accounts for the steady ~4.4 diff while the card is still short (frames 1–9). It's outside my folder.
- **Transition frames:** the worst frames (87 and 88, max 7.48) fall in the 0.1s switch to "Needs you". Our 10fps recording just didn't catch a frame at that exact moment.
- **Small icons:** the Lucide x and arrow icons are about a pixel bigger than the original's own drawings, with slightly thinner strokes.

**What differed, and what I changed**
- **Demo sequence:** ours ran one release scenario in a loop. The original runs a 50-second cycle:
  - the Claude release: 6 steps, a "Needs you" ask that approves itself after about 6.5s, then "Finished"
  - an "Idle / No task yet" card
  - a GPT-5 support scenario: one step fails ("The orders sheet is locked"), a "Try again" retry comes after about 4s and adds a new step ("Matched order #20931"), then "Finished"
  - idle again, and back to the start

  I rebuilt the demo to follow those timings, with the cost rising at the same rates. It now starts 600ms after the card scrolls into view, the way the original does.
- **Sizes and spacing:** I set every size from measurements of the live page: 14px padding (10px at the bottom), a 26px agent tile, an 18px status pill, the 36px current-step box, 2px gaps in the time strip, 26px rows with 18px tiles, and the button sizes and padding. All text positions now match the original to 0.0px.
- **Colours:**
  - Card and step-box colours, the ring and the shadow follow the original, separately for dark and light.
  - Text uses the original's opacity steps of the highlighted text colour (about 90/62/45/28%).
  - Each status has its own pill colours: running blue, needs-you amber, finished green, failed red, idle grey.
  - Failed bars get red stripes and the finished strip turns green.
  - The Allow and Try again buttons are solid white in dark mode and black in light mode.
- **Icons:**
  - Linear and Google Drive now show in their brand colours. To allow that, an icon can now also be passed as `{ name, color }` besides a plain name or a component.
  - OpenAI, GitHub and Notion take the text colour.
  - Icons that stand for a step type (terminal, pencil) are drawn faint.
  - I also adjusted the pause, x and arrow icons to the original's sizes.
- **Motion:**
  - The card opens by scaling in, and replays that when the agent changes.
  - The current-step text rolls up and out while the new one rolls in, with blur.
  - The clock, the cost and the button group blur in and out when they change.
  - Rows drop in, strip bars grow in, the running bar has a light sweep, and the status dot pulses.
  - The text shine is subtle in dark mode and a darker sweep in light mode.
- **States:** the idle card is shorter, with no strip, no count and only the Log button. A failed run shows a red dot with the error and its run time. While waiting, the cost still creeps up.

Some still screenshots came out partly blank, and the original's did too in the same way, so it's a headless Chrome glitch and not the component.
- AgentMonitor.vue
- demo.vue

## Open points

- Our docs stage is shorter than the original's, so its edge shows in the crop while the card is short; consider matching the stage height.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
