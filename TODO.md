# TODO: catalogue of the original

Everything the original offers, checked against `ui/agentui/`. Item list from its public listing pages, cross-checked with its public repo and per-item docs (all five sections matched one to one). Snapshot of 2026-12-17.

**Done**: ✅ a folder `ui/agentui/<category>/<slug>/` with `meta.ts` and `demo.vue` · 🟡 partial · ⬜ not started.

**Difficulty to rebuild** (one person, in our stack):

- **S**: under ~300 lines; static or one simple animation, or mostly composes parts we have.
- **M**: ~300-600 lines; a few interactive parts, one animation system, or a screen built from existing components.
- **L**: ~600-950 lines; several linked parts, custom SVG layout, drag, springs, live timelines.
- **XL**: ~950+ lines; canvas with pan/zoom, WebGL, node editors, or many sub-parts and keyboard models.

For done items the rating comes from the size of our port; for others from the docs (props, keyboard, motion, dependencies) and, for free items, the size of the free source.

## Summary

| Section | Total | Done | Partial | Free | Pro |
| --- | --- | --- | --- | --- | --- |
| Components | 194 | 188 | 2 | 51 | 143 |
| Screens | 64 | 0 | 0 | 0 | 64 |
| Blocks | 17 | 0 | 0 | 2 | 15 |
| Illustrations | 31 | 0 | 0 | 18 | 13 |
| Motion | 11 | 0 | 0 | 4 | 7 |
| **All** | **317** | **188** | **2** | **75** | **242** |

## Components

| Done | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- |
| ✅ | Agent Activity Log | pro | Agents | L: ours ~723 lines: diagram layout | `agent-activity-log` (ours: `agents/`) |
| ✅ | Agent Board | pro | Agents | L: ours ~793 lines | `agent-board` (ours: `agents/`) |
| ✅ | Agent Branches | pro | Agents | L: ours ~787 lines: diagram layout | `agent-branches` (ours: `agents/`) |
| ✅ | Agent Checkpoints | pro | Agents | M: ours ~494 lines: diagram layout | `agent-checkpoints` (ours: `agents/`) |
| ✅ | Agent Consensus | pro | Agents | L: ours ~618 lines | `agent-consensus` (ours: `agents/`) |
| ✅ | Agent Crew | pro | Agents | XL: ours ~953 lines: diagram layout, live updates | `agent-crew` (ours: `agents/`) |
| 🟡 | Agent Cursors | pro | Agents | L: ours ~949 lines: live updates, typing, editing | `agent-cursors` (ours: `agents/`); ported but hidden/skipped (`hidden: true` in meta) |
| 🟡 | Agent Finder | pro | Agents | XL: ours ~1093 lines | `agent-finder` (ours: `agents/`); ported but hidden/skipped (`hidden: true` in meta) |
| ✅ | Agent Findings | pro | Agents | M: ours ~351 lines | `agent-findings` (ours: `agents/`) |
| ✅ | Agent Flame Graph | pro | Agents | L: ours ~893 lines: diagram layout | `agent-flame-graph` (ours: `agents/`) |
| ✅ | Agent Fleet | pro | Agents | L: ours ~783 lines: diagram layout | `agent-fleet` (ours: `agents/`) |
| ✅ | Agent Graph | pro | Agents | L: ours ~847 lines: diagram layout | `agent-graph` (ours: `agents/`) |
| ✅ | Agent Handoff | pro | Agents | L: ours ~616 lines | `agent-handoff` (ours: `agents/`) |
| ✅ | Agent Inbox | pro | Agents | M: ours ~559 lines: live updates | `agent-inbox` (ours: `agents/`) |
| ⬜ | Agent Island | pro | Agents | L: pill morphs into panel, spring widths, progress ring | `agent-island` |
| ✅ | Agent Issue Stack | pro | Agents | M: ours ~472 lines | `agent-issue-stack` (ours: `agents/`) |
| ✅ | Agent Lanes | pro | Agents | M: ours ~462 lines: chart/timeline, live updates | `agent-lanes` (ours: `agents/`) |
| ✅ | Agent Ledger | pro | Agents | M: ours ~421 lines: editing | `agent-ledger` (ours: `agents/`) |
| ✅ | Agent Loop | pro | Agents | XL: ours ~978 lines | `agent-loop` (ours: `agents/`) |
| ✅ | Agent Mailroom | pro | Agents | L: ours ~782 lines | `agent-mailroom` (ours: `agents/`) |
| ✅ | Agent Metro Map | pro | Agents | L: ours ~870 lines: diagram layout | `agent-metro-map` (ours: `agents/`) |
| ✅ | Agent Monitor | pro | Agents | L: ours ~751 lines: live updates | `agent-monitor` (ours: `agents/`) |
| ✅ | Agent Org Chart | pro | Agents | XL: ours ~979 lines: diagram layout, chart/timeline | `agent-org-chart` (ours: `agents/`) |
| ✅ | Agent Overlap Map | pro | Agents | L: ours ~679 lines | `agent-overlap-map` (ours: `agents/`) |
| ✅ | Agent Plan | pro | Agents | L: ours ~770 lines: drag, live updates, editing | `agent-plan` (ours: `agents/`) |
| ✅ | Agent Queue | pro | Agents | XL: ours ~1081 lines: chart/timeline | `agent-queue` (ours: `agents/`) |
| ✅ | Agent Recap | pro | Agents | M: ours ~466 lines: chart/timeline | `agent-recap` (ours: `agents/`) |
| ✅ | Agent Roadmap | pro | Agents | L: ours ~769 lines: chart/timeline, calendar | `agent-roadmap` (ours: `agents/`) |
| ✅ | Agent Router | pro | Agents | L: ours ~917 lines | `agent-router` (ours: `agents/`) |
| ✅ | Agent Sequence | pro | Agents | L: ours ~651 lines: diagram layout | `agent-sequence` (ours: `agents/`) |
| ✅ | Agent State Machine | pro | Agents | L: ours ~770 lines: diagram layout | `agent-state-machine` (ours: `agents/`) |
| ✅ | Agent Steering | pro | Agents | M: ours ~482 lines | `agent-steering` (ours: `agents/`) |
| ⬜ | Agent Task Queue | pro | Agents | L: card stack fans into reorderable list, rolling counts | `agent-task-queue` |
| ✅ | Agent Time Split | pro | Agents | S: ours ~251 lines | `agent-time-split` (ours: `agents/`) |
| ✅ | Agent Timing | pro | Agents | M: ours ~561 lines: diagram layout | `agent-timing` (ours: `agents/`) |
| ✅ | Agent Trail | pro | Agents | M: ours ~592 lines: diagram layout, live updates | `agent-trail` (ours: `agents/`) |
| ✅ | Agent Tree | pro | Agents | M: ours ~535 lines: diagram layout, live updates | `agent-tree` (ours: `agents/`) |
| ✅ | Agent Workbench | pro | Agents | M: ours ~587 lines | `agent-workbench` (ours: `agents/`) |
| ✅ | Approval Card | pro | Agents | M: ours ~481 lines: keyboard | `approval-card` (ours: `agents/`) |
| ✅ | Approval Gates | pro | Agents | L: ours ~714 lines | `approval-gates` (ours: `agents/`) |
| ✅ | Autonomy Dial | pro | Agents | M: ours ~317 lines | `autonomy-dial` (ours: `agents/`) |
| ✅ | Away Summary | pro | Agents | M: ours ~412 lines | `away-summary` (ours: `agents/`) |
| ✅ | Belief Trail | pro | Agents | M: ours ~582 lines | `belief-trail` (ours: `agents/`) |
| ✅ | Blocked on You | pro | Agents | L: ours ~612 lines | `blocked-on-you` (ours: `agents/`) |
| ✅ | Case Model | pro | Agents | XL: ours ~978 lines | `case-model` (ours: `agents/`) |
| ✅ | Collaboration Stream | pro | Agents | XL: ours ~979 lines | `collaboration-stream` (ours: `agents/`) |
| ✅ | Commit Trail | pro | Agents | L: ours ~926 lines | `commit-trail` (ours: `agents/`) |
| ✅ | Computer Use | pro | Agents | M: ours ~399 lines | `computer-use` (ours: `agents/`) |
| ⬜ | Confidence Gate | pro | Agents | L: draggable threshold over score scale, light paths | `confidence-gate` |
| ✅ | Conflict Radar | pro | Agents | M: ours ~599 lines: diagram layout | `conflict-radar` (ours: `agents/`) |
| ✅ | Context Compaction | pro | Agents | M: ours ~573 lines: chart/timeline | `context-compaction` (ours: `agents/`) |
| ✅ | Context Map | pro | Agents | L: ours ~893 lines: diagram layout | `context-map` (ours: `agents/`) |
| ✅ | Context Relay | pro | Agents | L: ours ~617 lines | `context-relay` (ours: `agents/`) |
| ✅ | Context Window | pro | Agents | M: ours ~441 lines | `context-window` (ours: `agents/`) |
| ✅ | Cost Waterfall | pro | Agents | L: ours ~735 lines: chart/timeline | `cost-waterfall` (ours: `agents/`) |
| ✅ | Critical Path | pro | Agents | XL: ours ~961 lines: drag, chart/timeline | `critical-path` (ours: `agents/`) |
| ✅ | Decision Card | pro | Agents | M: ours ~584 lines | `decision-card` (ours: `agents/`) |
| ✅ | Decision Loop | pro | Agents | L: ours ~873 lines: typing | `decision-loop` (ours: `agents/`) |
| ✅ | Decision Pipeline | pro | Agents | L: ours ~876 lines: typing | `decision-pipeline` (ours: `agents/`) |
| ✅ | Decision Table | pro | Agents | L: ours ~779 lines | `decision-table` (ours: `agents/`) |
| ✅ | Decision Tree | pro | Agents | XL: ours ~1075 lines: diagram layout | `decision-tree` (ours: `agents/`) |
| ✅ | Deep Research Progress | pro | Agents | L: ours ~848 lines | `deep-research-progress` (ours: `agents/`) |
| ✅ | Delegate Board | pro | Agents | L: ours ~868 lines: drag | `delegate-board` (ours: `agents/`) |
| ✅ | Diff Timeline | pro | Agents | L: ours ~676 lines: chart/timeline, editing | `diff-timeline` (ours: `agents/`) |
| ✅ | Extraction Review | pro | Agents | XL: ours ~1144 lines | `extraction-review` (ours: `agents/`) |
| ✅ | Fallback Chain | pro | Agents | L: ours ~693 lines: diagram layout | `fallback-chain` (ours: `agents/`) |
| ✅ | Fan-out Grid | pro | Agents | M: ours ~488 lines: live updates | `fan-out-grid` (ours: `agents/`) |
| ✅ | Feedback Memory | pro | Agents | M: ours ~580 lines | `feedback-memory` (ours: `agents/`) |
| ✅ | Flow Builder | pro | Agents | XL: ours ~1030 lines | `flow-builder` (ours: `agents/`) |
| ✅ | Guardrail Funnel | pro | Agents | L: ours ~704 lines | `guardrail-funnel` (ours: `agents/`) |
| ✅ | Handoff Relay | pro | Agents | L: ours ~690 lines: live updates | `handoff-relay` (ours: `agents/`) |
| ✅ | Handoff Swimlanes | pro | Agents | L: ours ~906 lines | `handoff-swimlanes` (ours: `agents/`) |
| ✅ | Inline Diff | pro | Agents | M: ours ~578 lines: floating layer, editing | `inline-diff` (ours: `agents/`) |
| ✅ | Judge Bracket | pro | Agents | L: ours ~608 lines | `judge-bracket` (ours: `agents/`) |
| ✅ | Latency Range | pro | Agents | M: ours ~308 lines: chart/timeline | `latency-range` (ours: `agents/`) |
| ⬜ | Mail Compose | pro | Agents | L: typed draft with variable pills, link chips, contact picker | `mail-compose` |
| ✅ | Memory Graph | pro | Agents | XL: ours ~1090 lines | `memory-graph` (ours: `agents/`) |
| ✅ | Memory Panel | pro | Agents | L: ours ~718 lines: editing | `memory-panel` (ours: `agents/`) |
| ✅ | Model Router | pro | Agents | L: ours ~945 lines | `model-router` (ours: `agents/`) |
| ✅ | Parallel Attempts | pro | Agents | M: ours ~408 lines: chart/timeline, live updates | `parallel-attempts` (ours: `agents/`) |
| ✅ | Permission Request | pro | Agents | M: ours ~560 lines | `permission-request` (ours: `agents/`) |
| ✅ | Petri Net | pro | Agents | L: ours ~690 lines: diagram layout | `petri-net` (ours: `agents/`) |
| ✅ | Plan vs Actual | pro | Agents | M: ours ~530 lines: chart/timeline | `plan-vs-actual` (ours: `agents/`) |
| ✅ | Prompt History | pro | Agents | L: ours ~618 lines: diagram layout, editing | `prompt-history` (ours: `agents/`) |
| ✅ | Rate Limit Planner | pro | Agents | XL: ours ~1144 lines: drag, chart/timeline | `rate-limit-planner` (ours: `agents/`) |
| ✅ | Reasoning Summary | pro | Agents | L: ours ~741 lines: chart/timeline | `reasoning-summary` (ours: `agents/`) |
| ✅ | Repo Map | pro | Agents | L: ours ~672 lines: diagram layout, editing | `repo-map` (ours: `agents/`) |
| ✅ | Rerank List | pro | Agents | M: ours ~560 lines | `rerank-list` (ours: `agents/`) |
| ✅ | Response Stream | pro | Agents | M: ours ~522 lines: live updates | `response-stream` (ours: `agents/`) |
| ✅ | Review Center | pro | Agents | XL: ours ~1271 lines: editing | `review-center` (ours: `agents/`) |
| ✅ | Rewind Branches | pro | Agents | L: ours ~740 lines: diagram layout | `rewind-branches` (ours: `agents/`) |
| ✅ | Root Cause Tree | pro | Agents | L: ours ~726 lines: diagram layout | `root-cause-tree` (ours: `agents/`) |
| ✅ | Run Controls | pro | Agents | L: ours ~668 lines | `run-controls` (ours: `agents/`) |
| ✅ | Run Transit | pro | Agents | M: ours ~323 lines: chart/timeline | `run-transit` (ours: `agents/`) |
| ✅ | Run Window | pro | Agents | M: ours ~487 lines: drag | `run-window` (ours: `agents/`) |
| ✅ | Running Now | pro | Agents | M: ours ~465 lines: chart/timeline, live updates | `running-now` (ours: `agents/`) |
| ✅ | Scheduled Runs | pro | Agents | XL: ours ~1058 lines: calendar | `scheduled-runs` (ours: `agents/`) |
| ✅ | Self-Review Loop | pro | Agents | M: ours ~537 lines | `self-review-loop` (ours: `agents/`) |
| ✅ | Source Map | pro | Agents | L: ours ~742 lines: typing | `source-map` (ours: `agents/`) |
| ✅ | Taint Flow | pro | Agents | L: ours ~663 lines: diagram layout | `taint-flow` (ours: `agents/`) |
| ✅ | Threat Model | pro | Agents | L: ours ~808 lines: diagram layout | `threat-model` (ours: `agents/`) |
| ✅ | Token Budget | pro | Agents | M: ours ~315 lines: chart/timeline | `token-budget` (ours: `agents/`) |
| ✅ | Token Flow | pro | Agents | L: ours ~892 lines: diagram layout | `token-flow` (ours: `agents/`) |
| ✅ | Tool Access Map | pro | Agents | L: ours ~748 lines: live updates | `tool-access-map` (ours: `agents/`) |
| ✅ | Tool Activity | pro | Agents | M: ours ~368 lines | `tool-activity` (ours: `agents/`) |
| ✅ | Tool Call Card | free | Agents | L: ours ~938 lines: live updates | `tool-call-card` (ours: `agents/`) |
| ✅ | Tool Calls Network | pro | Agents | XL: ours ~1221 lines: diagram layout, chart/timeline | `tool-calls-network` (ours: `agents/`) |
| ✅ | Trace Waterfall | pro | Agents | L: ours ~918 lines: chart/timeline, live updates | `trace-waterfall` (ours: `agents/`) |
| ✅ | Voice Session | pro | Agents | XL: ours ~1092 lines: live updates, audio waves | `voice-session` (ours: `agents/`) |
| ✅ | Workflow Run Timeline | pro | Agents | L: ours ~667 lines: chart/timeline | `workflow-run-timeline` (ours: `agents/`) |
| ✅ | Button | free | Buttons | M: ours ~376 lines | `button` (ours: `buttons/`) |
| ✅ | Icon Button | free | Buttons | S: ours ~195 lines: floating layer | `icon-button` (ours: `buttons/`) |
| ✅ | Reaction Bar | free | Buttons | S: ours ~220 lines | `reaction-bar` (ours: `buttons/`) |
| ✅ | Toggle Group | free | Buttons | S: ours ~290 lines | `toggle-group` (ours: `buttons/`) |
| ✅ | Card | free | Cards | S: ours ~197 lines | `card` (ours: `cards/`) |
| ✅ | Email Draft | free | Cards | L: ours ~735 lines: editing | `email-draft` (ours: `cards/`) |
| ✅ | Project Card | pro | Cards | M: ours ~570 lines | `project-card` (ours: `cards/`) |
| ✅ | Smart Recommendation | free | Cards | M: ours ~518 lines: editing | `smart-recommendation` (ours: `cards/`) |
| ✅ | Tips Panel | free | Cards | M: ours ~312 lines | `tips-panel` (ours: `cards/`) |
| ✅ | AI Answer | pro | Chat | L: ours ~761 lines: live updates | `ai-answer` (ours: `chat/`) |
| ✅ | Chat Composer | pro | Chat | L: ours ~693 lines: audio waves | `chat-composer` (ours: `chat/`) |
| ✅ | Cited Answer | pro | Chat | M: ours ~597 lines | `cited-answer` (ours: `chat/`) |
| ✅ | Comment Thread | free | Chat | M: ours ~541 lines | `comment-thread` (ours: `chat/`) |
| ✅ | Comments Panel | pro | Chat | M: ours ~469 lines: editing | `comments-panel` (ours: `chat/`) |
| ✅ | Message Actions | free | Chat | L: ours ~696 lines: chart/timeline | `message-actions` (ours: `chat/`) |
| ✅ | Model Picker | pro | Chat | L: ours ~782 lines: chart/timeline, floating layer | `model-picker` (ours: `chat/`) |
| ✅ | Thinking Loader | free | Chat | M: ours ~405 lines | `thinking-loader` (ours: `agents/`) |
| ✅ | Thinking State | pro | Chat | M: ours ~366 lines: live updates | `thinking-state` (ours: `chat/`) |
| ✅ | Writing Assistant | pro | Chat | M: ours ~531 lines: live updates, audio waves | `writing-assistant` (ours: `chat/`) |
| ✅ | Avatar | free | Data display | M: ours ~429 lines | `avatar` (ours: `data-display/`) |
| ✅ | Badge | free | Data display | S: ours ~210 lines: live updates | `badge` (ours: `data-display/`) |
| ✅ | Breakdown Chart | pro | Data display | L: ours ~680 lines: chart/timeline | `breakdown-chart` (ours: `data-display/`) |
| ✅ | Calendar | pro | Data display | L: ours ~796 lines: calendar | `calendar` (ours: `data-display/`) |
| ✅ | Change Summary | free | Data display | S: ours ~213 lines | `change-summary` (ours: `data-display/`) |
| ✅ | Compact Breakdown | pro | Data display | M: ours ~381 lines: chart/timeline | `compact-breakdown` (ours: `data-display/`) |
| ✅ | Data Table | pro | Data display | L: ours ~911 lines: editing | `data-table` (ours: `data-display/`) |
| ✅ | Experiment Card | pro | Data display | M: ours ~548 lines: chart/timeline | `experiment-card` (ours: `data-display/`) |
| ✅ | Hover Card | free | Data display | M: ours ~424 lines: keyboard | `hover-card` (ours: `data-display/`) |
| ✅ | Inference Trace | pro | Data display | M: ours ~333 lines: chart/timeline, live updates | `inference-trace` (ours: `data-display/`) |
| ✅ | KPI Chart | pro | Data display | M: ours ~333 lines: chart/timeline, floating layer | `kpi-chart` (ours: `data-display/`) |
| ✅ | Metering Chart | pro | Data display | M: ours ~440 lines: chart/timeline, live updates | `metering-chart` (ours: `data-display/`) |
| ✅ | Model Fit | pro | Data display | M: ours ~352 lines | `model-fit` (ours: `data-display/`) |
| ✅ | Model Pull | pro | Data display | M: ours ~486 lines: chart/timeline | `model-pull` (ours: `data-display/`) |
| ✅ | Model Usage | pro | Data display | M: ours ~539 lines: chart/timeline | `model-usage` (ours: `data-display/`) |
| ✅ | Resizable | free | Data display | M: ours ~435 lines: drag, keyboard | `resizable` (ours: `data-display/`) |
| ✅ | Scroll Area | free | Data display | M: ours ~344 lines: drag, chart/timeline | `scroll-area` (ours: `data-display/`) |
| ✅ | Separator | free | Data display | S: ours ~99 lines | `separator` (ours: `data-display/`) |
| ✅ | Stat Card | pro | Data display | M: ours ~415 lines: chart/timeline | `stat-card` (ours: `data-display/`) |
| ✅ | Token Forecast | pro | Data display | L: ours ~616 lines: calendar | `token-forecast` (ours: `data-display/`) |
| ✅ | Tree View | free | Data display | M: ours ~482 lines: diagram layout, typing | `tree-view` (ours: `data-display/`) |
| ✅ | Trend Chart | pro | Data display | M: ours ~522 lines: chart/timeline, floating layer | `trend-chart` (ours: `data-display/`) |
| ✅ | Usage Meter | pro | Data display | L: ours ~710 lines: editing | `usage-meter` (ours: `data-display/`) |
| ✅ | Decision Inbox | free | Feedback | S: ours ~296 lines | `decision-inbox` (ours: `feedback/`) |
| ✅ | Dialog | free | Feedback | L: ours ~710 lines: floating layer | `dialog` (ours: `feedback/`) |
| ✅ | Empty State | free | Feedback | S: ours ~94 lines | `empty-state` (ours: `feedback/`) |
| ✅ | Notification Stack | free | Feedback | M: ours ~344 lines | `notification-stack` (ours: `feedback/`) |
| ✅ | Progress Tracker | free | Feedback | S: ours ~276 lines: chart/timeline | `progress-tracker` (ours: `feedback/`) |
| ✅ | Setup Guide | pro | Feedback | S: ours ~281 lines: chart/timeline | `setup-guide` (ours: `feedback/`) |
| ✅ | Skeleton | free | Feedback | S: ours ~99 lines | `skeleton` (ours: `feedback/`) |
| ✅ | Spinner | free | Feedback | S: ours ~42 lines: live updates | `spinner` (ours: `feedback/`) |
| ✅ | Toaster | pro | Feedback | L: ours ~708 lines | `toaster` (ours: `feedback/`) |
| ✅ | Tooltip | free | Feedback | M: ours ~363 lines: keyboard | `tooltip` (ours: `feedback/`) |
| ✅ | Billing Schedule | pro | Inputs | L: ours ~924 lines: live updates | `billing-schedule` (ours: `inputs/`) |
| ✅ | Checkbox | free | Inputs | S: ours ~224 lines | `checkbox` (ours: `inputs/`) |
| ✅ | Color Picker | free | Inputs | L: ours ~799 lines | `color-picker` (ours: `inputs/`) |
| ✅ | Combobox | pro | Inputs | L: ours ~631 lines: keyboard | `combobox` (ours: `inputs/`) |
| ✅ | Date Picker | free | Inputs | L: ours ~617 lines: calendar, keyboard | `date-picker` (ours: `inputs/`) |
| ✅ | Date Range Picker | pro | Inputs | L: ours ~677 lines: calendar, keyboard | `date-range-picker` (ours: `inputs/`) |
| ✅ | Dropzone | pro | Inputs | M: ours ~552 lines: drag, typing | `dropzone` (ours: `inputs/`) |
| ✅ | Filter Menu | free | Inputs | M: ours ~441 lines: keyboard | `filter-menu` (ours: `inputs/`) |
| ✅ | Form Field | free | Inputs | S: ours ~180 lines | `form-field` (ours: `inputs/`) |
| ✅ | Integration Settings | pro | Inputs | L: ours ~646 lines: chart/timeline | `integration-settings` (ours: `inputs/`) |
| ✅ | Number Input | free | Inputs | M: ours ~557 lines | `number-input` (ours: `inputs/`) |
| ✅ | OTP Input | free | Inputs | L: ours ~714 lines | `otp-input` (ours: `inputs/`) |
| ✅ | Prompt Library | pro | Inputs | M: ours ~572 lines: typing | `prompt-library` (ours: `inputs/`) |
| ✅ | Rating | free | Inputs | M: ours ~379 lines | `rating` (ours: `inputs/`) |
| ✅ | Select | free | Inputs | M: ours ~511 lines: typing | `select` (ours: `inputs/`) |
| ✅ | Stepper Form | pro | Inputs | L: ours ~895 lines | `stepper-form` (ours: `inputs/`) |
| ✅ | Switch | free | Inputs | S: ours ~187 lines | `switch` (ours: `inputs/`) |
| ✅ | Tag Input | free | Inputs | M: ours ~465 lines: editing | `tag-input` (ours: `inputs/`) |
| ✅ | Text Area | free | Inputs | M: ours ~408 lines: keyboard | `text-area` (ours: `inputs/`) |
| ✅ | Text Field | free | Inputs | M: ours ~480 lines | `text-field` (ours: `inputs/`) |
| ✅ | Time Picker | free | Inputs | L: ours ~710 lines: typing | `time-picker` (ours: `inputs/`) |
| ✅ | Breadcrumb | free | Navigation | M: ours ~492 lines: floating layer | `breadcrumb` (ours: `navigation/`) |
| ✅ | Command Menu | pro | Navigation | M: ours ~433 lines: keyboard | `command-menu` (ours: `navigation/`) |
| ✅ | Context Menu | free | Navigation | L: ours ~815 lines: keyboard, floating layer | `context-menu` (ours: `navigation/`) |
| ✅ | Dropdown Menu | free | Navigation | L: ours ~793 lines: keyboard, typing, floating layer | `dropdown-menu` (ours: `navigation/`) |
| ✅ | Integration Picker | pro | Navigation | L: ours ~679 lines: floating layer | `integration-picker` (ours: `navigation/`) |
| ✅ | Pagination | free | Navigation | M: ours ~312 lines | `pagination` (ours: `navigation/`) |
| ✅ | Popover | free | Navigation | M: ours ~368 lines | `popover` (ours: `navigation/`) |
| ✅ | Profile Menu | free | Navigation | M: ours ~320 lines: floating layer | `profile-menu` (ours: `navigation/`) |
| ✅ | Segmented Control | free | Navigation | M: ours ~543 lines: drag | `segmented-control` (ours: `navigation/`) |
| ✅ | Code Block | free | Text | M: ours ~440 lines | `code-block` (ours: `text/`) |
| ✅ | Kbd | free | Text | S: ours ~182 lines: keyboard | `kbd` (ours: `text/`) |

## Screens

| Done | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- |
| ⬜ | Accounts / Database | pro | App screens | M: airy table with Filter Menu | `accounts-database` |
| ⬜ | Agent / Activity | pro | App screens | M: day-grouped step log with undo | `agent-activity` |
| ⬜ | Agent / Agents | pro | App screens | L: agent cards, side panel, mark drawn as you type | `agents` |
| ⬜ | Agent / Executions | pro | App screens | L: run waterfall on shared timeline, side panel | `agent-executions` |
| ⬜ | Agent / Guardrails | pro | App screens | L: rules list, live one-minute lane, approvals | `agent-guardrails` |
| ⬜ | Agent / HQ | pro | App screens | M: mostly composes Agent Board, Stat Card, Trend Chart | `agent-hq` |
| ⬜ | Agent / Inbox | pro | App screens | L: one-question-at-a-time flow, 21 props, many shortcuts | `inbox` |
| ⬜ | Agent / Inbox Board | pro | App screens | M: three-column board with side panel | `agent-inbox-board` |
| ⬜ | Agent / Investigation | pro | App screens | M: composes Agent Branches plus findings and fix | `agent-investigation` |
| ⬜ | Agent / Memory | pro | App screens | L: grouped memories with provenance and approvals | `agent-memory` |
| ⬜ | Agent / Model Usage | pro | App screens | M: KPI strip, Trend Chart, model table | `agent-analytics` |
| ⬜ | Agent / Orchestration | pro | App screens | XL: pan/zoom canvas tree, live trace panel, roving focus | `agent-orchestration` |
| ⬜ | Agent / Permissions | pro | App screens | M: preset choice, app list, per-app actions | `agent-permissions` |
| ⬜ | Agent / Releases | pro | App screens | L: staged rollout, gates, prompt diff | `agent-releases` |
| ⬜ | Agent / Roadmap | pro | App screens | M: composes Agent Roadmap plus filters | `agents-roadmap` |
| ⬜ | Agent / Run Detail | pro | App screens | L: step bars on a time axis, in/out panels | `agent-run-detail` |
| ⬜ | Agent / Schedules | pro | App screens | L: live time line with run marks, schedule list | `agent-schedules` |
| ⬜ | Agent / Skills | pro | App screens | M: skill cards with switches, discover, detail | `agent-skills` |
| ⬜ | Agent / Step Inspector | pro | App screens | L: per-item in/out, Ask why, re-run | `agent-step-inspector` |
| ⬜ | Agent / Tasks | pro | App screens | L: grouped task list, detail panel, 19 props | `agent-tasks` |
| ⬜ | Agent / Thread | pro | App screens | XL: chat with task/decision cards, folded tools, reconnect; 30 props | `agent-thread` |
| ⬜ | Agent / Tool Calls | pro | App screens | XL: tool org chart, failure handling, call table | `agent-tool-calls` |
| ⬜ | Agent / Usage | pro | App screens | L: cumulative spend vs budget chart, breakdowns | `agent-usage` |
| ⬜ | Agent / Workload | pro | App screens | M: hour-by-agent activity map, live hour | `agent-workload` |
| ⬜ | Agent Run / Handoffs | pro | App screens | M: composes Handoff Swimlanes | `agent-handoffs` |
| ⬜ | AI Chat / Agent Run | pro | App screens | L: chat plus per-agent dot-grid step views | `ai-chat-agents` |
| ⬜ | AI Chat / Agents | pro | App screens | M: composes chat parts plus a brief form | `agent-chat` |
| ⬜ | AI Chat / Double Sidebar | pro | App screens | M: double sidebar; needs Agent / Thread | `agent-chat-rail` |
| ⬜ | AI Chat / Fix Connection | pro | App screens | L: chat plus step-by-step connection checks | `ai-chat-connection` |
| ⬜ | AI Chat / Overview | pro | App screens | M: start page plus activity and usage widgets | `assistant-overview` |
| ⬜ | AI Chat / Progress | pro | App screens | M: chat plus progress side panel | `agent-chat-progress` |
| ⬜ | AI Chat / Revenue Analyst | pro | App screens | L: chat answering with KPI cards and charts | `ai-chat-revenue` |
| ⬜ | AI Chat / Run | pro | App screens | M: composes Agent Plan, Tool Call Card, Approval Card, Inline Diff | `agent-run` |
| ⬜ | AI Chat / Spend Planner | pro | App screens | L: spend charts plus a three-lever savings model | `ai-chat-spend` |
| ⬜ | AI Chat / Start | pro | App screens | S: greeting, Chat Composer, suggestions | `assistant-home` |
| ⬜ | AI Chat / Workflow Builder | pro | App screens | XL: chat plus workflow canvas with test runs | `ai-chat-workflow` |
| ⬜ | AI Search / Prompt Explorer | pro | App screens | M: gradient hero, keyword tables | `prompt-explorer` |
| ⬜ | AI Search / Regions | pro | App screens | L: world choropleth map plus ranking | `brand-regions` |
| ⬜ | Analytics | pro | App screens | M: Stat Card and Trend Chart composition | `analytics` |
| ⬜ | App Shell Flat | pro | App screens | M: flat variant of App Shell | `app-shell-flat` |
| ⬜ | App Shell Inset | pro | App screens | XL: collapsible sidebar, resizable work area, 29 props; base of every screen | `app-shell`; build first: nearly every screen needs it |
| ⬜ | CRM | pro | App screens | M: Data Table plus pipeline view tabs | `crm` |
| ⬜ | Evals | pro | App screens | M: KPI Chart and Inline Diff plus test table | `evals` |
| ⬜ | Folders / Detail | pro | App screens | S: breadcrumbs, file cards, empty state | `folder` |
| ⬜ | Folders / Overview | pro | App screens | M: tabs, search, sort, grid/list toggle | `files` |
| ⬜ | Integrations | pro | App screens | S: app directory with connect states | `integrations` |
| ⬜ | Kanban Board | pro | App screens | L: drag between columns, list view, filters | `kanban` |
| ⬜ | Mail / Inbox | pro | App screens | L: foldable groups, drafted replies, many shortcuts | `mail-inbox` |
| ⬜ | Onboarding | pro | App screens | M: multi-step setup plus checklist | `onboarding` |
| ⬜ | Onboarding / Brand | pro | App screens | M: form step on Onboarding / Website frame | `onboarding-brand` |
| ⬜ | Onboarding / Ready | pro | App screens | M: summary step on Onboarding / Website frame | `onboarding-ready` |
| ⬜ | Onboarding / Tone | pro | App screens | M: form plus test chat in that tone | `onboarding-tone` |
| ⬜ | Onboarding / Website | pro | App screens | L: URL chips plus live dashboard; base of other onboarding steps | `onboarding-website`; needed by onboarding-brand/-tone/-ready |
| ⬜ | Schedule | pro | App screens | M: composes Calendar and Dialog | `schedule` |
| ⬜ | Settings / Billing | pro | App screens | M: plan, usage, pricing toggle, invoices | `settings-subscription` |
| ⬜ | Settings / General | pro | App screens | S: rows, context field, danger zone | `settings-general` |
| ⬜ | Settings / Models | pro | App screens | M: grouped model switches, endpoints, keys | `settings-models` |
| ⬜ | Settings / Notifications | pro | App screens | M: channel table, digest, quiet hours | `settings-notifications` |
| ⬜ | Settings / Preferences | pro | App screens | M: model pickers, tiles, memories | `settings-preferences` |
| ⬜ | Settings / Privacy | pro | App screens | S: switches, sessions, danger zone | `settings-privacy` |
| ⬜ | Settings / Profile | pro | App screens | M: settings sidebar and rows; base of other settings | `settings-profile`; its sidebar is needed by the other settings screens |
| ⬜ | Settings / Security | pro | App screens | M: domains, SSO rules, IP allowlist | `settings-security` |
| ⬜ | Settings / Teams | pro | App screens | M: members table, filters, bulk actions, teams | `settings-members` |
| ⬜ | Workflow Builder | pro | App screens | XL: node canvas, drag from palette, curves, run playback | `workflow-builder` |

## Blocks

| Done | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- |
| ⬜ | Agent Overview | pro | Agents | M: composes six agent chart cards | `agent-overview` |
| ⬜ | Live Session | pro | Agents | L: conversation, plan and context linked by selection | `live-session` |
| ⬜ | Mission Control | pro | Agents | L: curve, fleet tree and inbox sharing one filter | `mission-control` |
| ⬜ | Mission Timeline | pro | Agents | L: curve, agent lanes and inbox sharing one filter | `mission-timeline` |
| ⬜ | Run Inspector | pro | Agents | XL: live tree with per-card call bars, connectors follow resize | `run-inspector` |
| ⬜ | Workflow Monitor | pro | Agents | L: browser with gliding cursor plus live log lanes | `workflow-monitor` |
| ⬜ | KPI Board | pro | Analytics | L: animated charts, rolling numbers, range switch | `kpi-board` |
| ⬜ | Metrics Dashboard | pro | Analytics | M: built from Stat Card and Trend Chart | `metrics-dashboard` |
| ⬜ | Revenue Chat | pro | Analytics | L: chat with charts, brush-select on a chart | `revenue-chat` |
| ⬜ | Invoice & Credit Note | pro | Billing | M: stacked sheets, line selection, amounts | `invoice-credit` |
| ⬜ | Agent Gallery | pro | Feature sections | M: panels gliding open by width | `agent-gallery` |
| ⬜ | App Directory | pro | Integrations | M: categories, filters, connect flow | `app-directory` |
| ⬜ | Pricing Plans | pro | Pricing | S: period switch, three cards, rolling prices | `pricing-plans` |
| ⬜ | Client Context | pro | Productivity | L: KPI sparklines, context timeline, notes and files | `client-context` |
| ⬜ | Task Board | pro | Productivity | L: kanban drag and drop, detail panel, filters | `task-board` |
| ⬜ | Logo Marquee | free | Social proof | M: rAF loop with inertia scrub | `logo-marquee`; free source ~600 lines |
| ⬜ | Testimonial Wall | free | Social proof | M: multi-column rAF loops with inertia | `testimonial-wall`; free source ~680 lines |

## Illustrations

| Done | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- |
| ⬜ | Agent Team | free | Card illustrations | M: typed prompt branching into agent cards | `agent-team`; free source ~440 lines |
| ⬜ | Cover Flow | free | Card illustrations | L: 3D carousel with spring, drag and flick | `cover-flow`; free source ~741 lines |
| ⬜ | Empty Calendar | free | Card illustrations | S: card stack fanning on hover | `empty-calendar`; free source ~204 lines |
| ⬜ | Enrichment Orbit | free | Card illustrations | S: CSS orbits | `enrichment-orbit`; free source ~183 lines |
| ⬜ | Frost Cloud | free | Card illustrations | M: character that blinks and follows the pointer | `frost-cloud`; free source ~366 lines |
| ⬜ | Ghosted Chat | free | Card illustrations | S: bubbles, shine, hover reply | `ghosted-chat`; free source ~305 lines |
| ⬜ | Glass Folder | pro | Card illustrations | S: frosted pocket tips on hover | `glass-folder` |
| ⬜ | Glow Cloud | free | Card illustrations | M: sibling of Frost Cloud | `glow-cloud`; free source ~368 lines; shares most code with frost-cloud |
| ⬜ | Integration Grid | free | Card illustrations | S: static honeycomb with hover | `integration-grid`; free source ~337 lines |
| ⬜ | Layer Stack | free | Card illustrations | M: isometric layers, autoplaying list | `layer-stack`; free source ~349 lines |
| ⬜ | Lead Sourcing | free | Card illustrations | S: tiles with a shine along a line | `lead-sourcing`; free source ~338 lines |
| ⬜ | Logo Cluster | free | Card illustrations | S: logos bounce out, ring turns | `logo-cluster`; free source ~249 lines |
| ⬜ | Model Orbit | free | Card illustrations | M: slanted ring, drag with inertia, sparks | `model-orbit`; free source ~497 lines |
| ⬜ | Model Wheel | free | Card illustrations | M: 3D drum, spring snap, drag and flick | `model-wheel`; free source ~333 lines |
| ⬜ | Outreach Branches | pro | Card illustrations | S: pulses down three lines | `outreach-branches` |
| ⬜ | Side Folder | free | Card illustrations | S: pocket swings open on hover | `side-folder`; free source ~160 lines |
| ⬜ | Tab Overload | free | Card illustrations | S: windows with hover highlight | `tab-overload`; free source ~196 lines |
| ⬜ | Team Invite | free | Card illustrations | S: one CSS loop | `team-invite`; free source ~298 lines |
| ⬜ | DACH Region | free | Maps | L: SVG map data for six regions, border band, menu | `region-dach`; free source ~733 lines |
| ⬜ | World Map Continental | pro | Maps | L: world SVG, coastline band per continent, menu | `world-map` |
| ⬜ | Agent Mode | pro | Product scenes | M: cursor glide, pill state, drifting gradient | `agent-mode` |
| ⬜ | Glow Keyboard | pro | Product scenes | L: glass keyboard, typing demo, wave per key | `glow-keyboard` |
| ⬜ | Inspect Agent Card | pro | Product scenes | M: tilted card with design-tool overlays | `inspect-agent-card` |
| ⬜ | Inspect Composer | pro | Product scenes | M: tilted composer with design-tool overlays | `inspect-composer` |
| ⬜ | Integration Beam | free | Product scenes | L: curved beams, pulses, layout morph | `integration-beam`; free source ~840 lines |
| ⬜ | Integration Flow | pro | Product scenes | M: pills on an arc, beam to hub | `integration-flow` |
| ⬜ | Model Menu | pro | Product scenes | S: gliding highlight in a model list | `model-menu` |
| ⬜ | Progress Pill | pro | Product scenes | S: pill with shimmer bar and glow | `progress-pill` |
| ⬜ | Project Flow | pro | Product scenes | M: build-up sequence, dragging hand | `project-flow` |
| ⬜ | Voice Capture | pro | Product scenes | S: loudness bars, timer, glow | `voice-capture` |
| ⬜ | Voice Orb | pro | Product scenes | L: canvas dot sphere with four states | `voice-orb` |

## Motion

| Done | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- |
| ⬜ | Apricot Gradient | pro | Backgrounds | L: WebGL shader with colour regulator | `apricot-gradient`; iris/lagoon share the same shader: S once one exists |
| ⬜ | Gradient Floor | pro | Backgrounds | M: two blurred drifting layers | `gradient-floor` |
| ⬜ | Grid Background | free | Backgrounds | S: drifting grid with reveal mask | `grid-background`; free source ~185 lines |
| ⬜ | Iris Gradient | pro | Backgrounds | L: WebGL shader with colour regulator | `iris-gradient`; same shader as apricot-gradient |
| ⬜ | Lagoon Gradient | pro | Backgrounds | L: WebGL shader with colour regulator | `lagoon-gradient`; same shader as apricot-gradient |
| ⬜ | Tilt Card | pro | Hover | S: pointer tilt with glare and spring back | `tilt-card` |
| ⬜ | Shimmer Loader | free | Loaders | S: shared viewport-pinned shimmer | `shimmer-loader`; free source ~152 lines |
| ⬜ | Number Ticker | free | Numbers | S: rolling digit columns | `number-ticker`; free source ~248 lines |
| ⬜ | Gradient Text | pro | Text | S: gradient blobs clipped to text | `gradient-text` |
| ⬜ | Text Reveal | free | Text | S: staggered blur-in on view | `text-reveal`; free source ~172 lines |
| ⬜ | Blur Crossfade | pro | Transitions | M: blur swap while the box glides to the new size | `blur-crossfade` |
