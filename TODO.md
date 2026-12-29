# TODO: catalogue of the original

Everything the original offers, checked against `ui/agentui/`. Item list from its public listing pages, cross-checked with its public repo and per-item docs (all five sections matched one to one). Item list snapshot of 2026-12-29; status updated 2026-12-29.

**Done**: ✅ a folder `ui/agentui/<category>/<slug>/` with `meta.ts` and `demo.vue` · 🟡 partial · ⬜ not started · ❌ not planned (code may exist but is hidden; left out of the progress counts).

**Priority**: per section. Components and Blocks **high**, Illustrations and Motion **medium**, Screens **low**.

**Order of work**: by priority, and within a priority from S to XL (small first). Each section lists its open rows in that order first, then the done rows, then the not-planned ones.

**Difficulty to rebuild** (one person, in our stack):

- **S**: under ~300 lines; static or one simple animation, or mostly composes parts we have.
- **M**: ~300-600 lines; a few interactive parts, one animation system, or a screen built from existing components.
- **L**: ~600-950 lines; several linked parts, custom SVG layout, drag, springs, live timelines.
- **XL**: ~950+ lines; canvas with pan/zoom, WebGL, node editors, or many sub-parts and keyboard models.

For done items the rating comes from the size of our port; for others from the docs (props, keyboard, motion, dependencies) and, for free items, the size of the free source.

## Summary

Remaining = not started (⬜). Progress = (done + partial) / (total − not planned).

| Section | Priority | Total | Done | Partial | Not planned | Remaining | Progress | Free | Pro |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Components | high | 207 | 204 | 0 | 3 | 0 | 100% | 51 | 156 |
| Blocks | high | 22 | 22 | 0 | 0 | 0 | 100% | 2 | 20 |
| Illustrations | medium | 32 | 32 | 0 | 0 | 0 | 100% | 18 | 14 |
| Motion | medium | 11 | 11 | 0 | 0 | 0 | 100% | 4 | 7 |
| Screens | low | 69 | 69 | 0 | 0 | 0 | 100% | 0 | 69 |
| **All** | | **341** | **338** | **0** | **3** | **0** | **100%** | **75** | **266** |

## Components

Priority **high**. Nothing left to build.

| Done | Priority | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| ✅ | high | Agent Group | pro | Agents | M: ours ~477 lines: pill unfolding into a lead with its subagents, logos fly to their rows | `agent-group` (ours: `agents/`) |
| ✅ | high | Agent Health Card | pro | Agents | L: ours ~769 lines: uptime strips per agent, folds | `agent-health-card` (ours: `agents/`) |
| ✅ | high | Agent Incident Card | pro | Agents | L: ours ~871 lines: error curve morphing from Ongoing to Resolved | `agent-incident-card` (ours: `agents/`) |
| ✅ | high | Agent Task Log | pro | Agents | L: ours ~657 lines: board column with log lines, chat and New Task | `agent-task-log` (ours: `agents/`) |
| ✅ | high | Handoff Request | pro | Agents | M: ours ~428 lines: waiting customer an agent hands to a person | `handoff-request` (ours: `agents/`) |
| ✅ | high | Agent Observability Stack | pro | Agents | XL: ours ~1105 lines: swipeable card stack, seven chart types | `agent-observability-stack` (ours: `agents/`) |
| ✅ | high | Agent Swimlane Card | pro | Agents | L: ours ~639 lines: folding card with live lanes and handoff lines | `agent-swimlane-card` (ours: `agents/`) |
| ✅ | high | Agent Task Card | pro | Agents | XL: ours ~1152 lines: folding card with branching subtasks and retries | `agent-task-card` (ours: `agents/`) |
| ✅ | high | Cache Flow | pro | Agents | L: ours ~835 lines: dotted flow of requests through a cache | `cache-flow` (ours: `agents/`) |
| ✅ | high | Merge Queue | pro | Agents | M: ours ~537 lines: branch graph merging in turn | `merge-queue` (ours: `agents/`) |
| ✅ | high | Model Cascade | pro | Agents | M: ours ~551 lines: items passing from small to large model to person | `model-cascade` (ours: `agents/`) |
| ✅ | high | Multi-Agent Run | pro | Agents | L: ours ~685 lines: leads and subagents following the newest work | `multi-agent-run` (ours: `agents/`) |
| ✅ | high | Tool Call Lens | pro | Agents | L: ours ~885 lines: latency scatter with a draggable time window | `tool-call-lens` (ours: `agents/`) |
| ✅ | high | Agent Activity Log | pro | Agents | L: ours ~723 lines: diagram layout | `agent-activity-log` (ours: `agents/`) |
| ✅ | high | Agent Board | pro | Agents | L: ours ~793 lines | `agent-board` (ours: `agents/`) |
| ✅ | high | Agent Branches | pro | Agents | L: ours ~787 lines: diagram layout | `agent-branches` (ours: `agents/`) |
| ✅ | high | Agent Checkpoints | pro | Agents | M: ours ~494 lines: diagram layout | `agent-checkpoints` (ours: `agents/`) |
| ✅ | high | Agent Consensus | pro | Agents | L: ours ~618 lines | `agent-consensus` (ours: `agents/`) |
| ✅ | high | Agent Crew | pro | Agents | XL: ours ~953 lines: diagram layout, live updates | `agent-crew` (ours: `agents/`) |
| ✅ | high | Agent Findings | pro | Agents | M: ours ~351 lines | `agent-findings` (ours: `agents/`) |
| ✅ | high | Agent Flame Graph | pro | Agents | L: ours ~893 lines: diagram layout | `agent-flame-graph` (ours: `agents/`) |
| ✅ | high | Agent Fleet | pro | Agents | L: ours ~783 lines: diagram layout | `agent-fleet` (ours: `agents/`) |
| ✅ | high | Agent Graph | pro | Agents | L: ours ~847 lines: diagram layout | `agent-graph` (ours: `agents/`) |
| ✅ | high | Agent Handoff | pro | Agents | L: ours ~616 lines | `agent-handoff` (ours: `agents/`) |
| ✅ | high | Agent Inbox | pro | Agents | M: ours ~559 lines: live updates | `agent-inbox` (ours: `agents/`) |
| ✅ | high | Agent Island | pro | Agents | L: ours ~707 lines: pill morphs into panel, spring widths, progress ring | `agent-island` (ours: `agents/`) |
| ✅ | high | Agent Issue Stack | pro | Agents | M: ours ~472 lines | `agent-issue-stack` (ours: `agents/`) |
| ✅ | high | Agent Lanes | pro | Agents | M: ours ~462 lines: chart/timeline, live updates | `agent-lanes` (ours: `agents/`) |
| ✅ | high | Agent Ledger | pro | Agents | M: ours ~421 lines: editing | `agent-ledger` (ours: `agents/`) |
| ✅ | high | Agent Loop | pro | Agents | XL: ours ~978 lines | `agent-loop` (ours: `agents/`) |
| ✅ | high | Agent Mailroom | pro | Agents | L: ours ~782 lines | `agent-mailroom` (ours: `agents/`) |
| ✅ | high | Agent Metro Map | pro | Agents | L: ours ~870 lines: diagram layout | `agent-metro-map` (ours: `agents/`) |
| ✅ | high | Agent Monitor | pro | Agents | L: ours ~751 lines: live updates | `agent-monitor` (ours: `agents/`) |
| ✅ | high | Agent Org Chart | pro | Agents | XL: ours ~979 lines: diagram layout, chart/timeline | `agent-org-chart` (ours: `agents/`) |
| ✅ | high | Agent Overlap Map | pro | Agents | L: ours ~679 lines | `agent-overlap-map` (ours: `agents/`) |
| ✅ | high | Agent Plan | pro | Agents | L: ours ~770 lines: drag, live updates, editing | `agent-plan` (ours: `agents/`) |
| ✅ | high | Agent Queue | pro | Agents | XL: ours ~1081 lines: chart/timeline | `agent-queue` (ours: `agents/`) |
| ✅ | high | Agent Recap | pro | Agents | M: ours ~466 lines: chart/timeline | `agent-recap` (ours: `agents/`) |
| ✅ | high | Agent Roadmap | pro | Agents | L: ours ~769 lines: chart/timeline, calendar | `agent-roadmap` (ours: `agents/`) |
| ✅ | high | Agent Router | pro | Agents | L: ours ~917 lines | `agent-router` (ours: `agents/`) |
| ✅ | high | Agent Sequence | pro | Agents | L: ours ~651 lines: diagram layout | `agent-sequence` (ours: `agents/`) |
| ✅ | high | Agent State Machine | pro | Agents | L: ours ~770 lines: diagram layout | `agent-state-machine` (ours: `agents/`) |
| ✅ | high | Agent Steering | pro | Agents | M: ours ~482 lines | `agent-steering` (ours: `agents/`) |
| ✅ | high | Agent Task Queue | pro | Agents | L: ours ~702 lines: card stack fans into reorderable list, rolling counts | `agent-task-queue` (ours: `agents/`) |
| ✅ | high | Agent Time Split | pro | Agents | S: ours ~251 lines | `agent-time-split` (ours: `agents/`) |
| ✅ | high | Agent Timing | pro | Agents | M: ours ~561 lines: diagram layout | `agent-timing` (ours: `agents/`) |
| ✅ | high | Agent Trail | pro | Agents | M: ours ~592 lines: diagram layout, live updates | `agent-trail` (ours: `agents/`) |
| ✅ | high | Agent Tree | pro | Agents | M: ours ~535 lines: diagram layout, live updates | `agent-tree` (ours: `agents/`) |
| ✅ | high | Agent Workbench | pro | Agents | M: ours ~587 lines | `agent-workbench` (ours: `agents/`) |
| ✅ | high | Approval Card | pro | Agents | M: ours ~481 lines: keyboard | `approval-card` (ours: `agents/`) |
| ✅ | high | Approval Gates | pro | Agents | L: ours ~714 lines | `approval-gates` (ours: `agents/`) |
| ✅ | high | Autonomy Dial | pro | Agents | M: ours ~317 lines | `autonomy-dial` (ours: `agents/`) |
| ✅ | high | Away Summary | pro | Agents | M: ours ~412 lines | `away-summary` (ours: `agents/`) |
| ✅ | high | Belief Trail | pro | Agents | M: ours ~582 lines | `belief-trail` (ours: `agents/`) |
| ✅ | high | Blocked on You | pro | Agents | L: ours ~612 lines | `blocked-on-you` (ours: `agents/`) |
| ✅ | high | Case Model | pro | Agents | XL: ours ~978 lines | `case-model` (ours: `agents/`) |
| ✅ | high | Collaboration Stream | pro | Agents | XL: ours ~979 lines | `collaboration-stream` (ours: `agents/`) |
| ✅ | high | Commit Trail | pro | Agents | L: ours ~926 lines | `commit-trail` (ours: `agents/`) |
| ✅ | high | Computer Use | pro | Agents | M: ours ~399 lines | `computer-use` (ours: `agents/`) |
| ✅ | high | Confidence Gate | pro | Agents | L: ours ~782 lines: draggable threshold over score scale, light paths | `confidence-gate` (ours: `agents/`) |
| ✅ | high | Conflict Radar | pro | Agents | M: ours ~599 lines: diagram layout | `conflict-radar` (ours: `agents/`) |
| ✅ | high | Context Compaction | pro | Agents | M: ours ~573 lines: chart/timeline | `context-compaction` (ours: `agents/`) |
| ✅ | high | Context Map | pro | Agents | L: ours ~893 lines: diagram layout | `context-map` (ours: `agents/`) |
| ✅ | high | Context Relay | pro | Agents | L: ours ~617 lines | `context-relay` (ours: `agents/`) |
| ✅ | high | Context Window | pro | Agents | M: ours ~441 lines | `context-window` (ours: `agents/`) |
| ✅ | high | Cost Waterfall | pro | Agents | L: ours ~735 lines: chart/timeline | `cost-waterfall` (ours: `agents/`) |
| ✅ | high | Critical Path | pro | Agents | XL: ours ~961 lines: drag, chart/timeline | `critical-path` (ours: `agents/`) |
| ✅ | high | Decision Card | pro | Agents | M: ours ~584 lines | `decision-card` (ours: `agents/`) |
| ✅ | high | Decision Loop | pro | Agents | L: ours ~873 lines: typing | `decision-loop` (ours: `agents/`) |
| ✅ | high | Decision Pipeline | pro | Agents | L: ours ~876 lines: typing | `decision-pipeline` (ours: `agents/`) |
| ✅ | high | Decision Table | pro | Agents | L: ours ~779 lines | `decision-table` (ours: `agents/`) |
| ✅ | high | Decision Tree | pro | Agents | XL: ours ~1075 lines: diagram layout | `decision-tree` (ours: `agents/`) |
| ✅ | high | Deep Research Progress | pro | Agents | L: ours ~848 lines | `deep-research-progress` (ours: `agents/`) |
| ✅ | high | Delegate Board | pro | Agents | L: ours ~868 lines: drag | `delegate-board` (ours: `agents/`) |
| ✅ | high | Diff Timeline | pro | Agents | L: ours ~676 lines: chart/timeline, editing | `diff-timeline` (ours: `agents/`) |
| ✅ | high | Extraction Review | pro | Agents | XL: ours ~1144 lines | `extraction-review` (ours: `agents/`) |
| ✅ | high | Fallback Chain | pro | Agents | L: ours ~693 lines: diagram layout | `fallback-chain` (ours: `agents/`) |
| ✅ | high | Fan-out Grid | pro | Agents | M: ours ~488 lines: live updates | `fan-out-grid` (ours: `agents/`) |
| ✅ | high | Feedback Memory | pro | Agents | M: ours ~580 lines | `feedback-memory` (ours: `agents/`) |
| ✅ | high | Flow Builder | pro | Agents | XL: ours ~1030 lines | `flow-builder` (ours: `agents/`) |
| ✅ | high | Guardrail Funnel | pro | Agents | L: ours ~704 lines | `guardrail-funnel` (ours: `agents/`) |
| ✅ | high | Handoff Relay | pro | Agents | L: ours ~690 lines: live updates | `handoff-relay` (ours: `agents/`) |
| ✅ | high | Handoff Swimlanes | pro | Agents | L: ours ~906 lines | `handoff-swimlanes` (ours: `agents/`) |
| ✅ | high | Inline Diff | pro | Agents | M: ours ~578 lines: floating layer, editing | `inline-diff` (ours: `agents/`) |
| ✅ | high | Judge Bracket | pro | Agents | L: ours ~608 lines | `judge-bracket` (ours: `agents/`) |
| ✅ | high | Latency Range | pro | Agents | M: ours ~308 lines: chart/timeline | `latency-range` (ours: `agents/`) |
| ✅ | high | Memory Graph | pro | Agents | XL: ours ~1090 lines | `memory-graph` (ours: `agents/`) |
| ✅ | high | Memory Panel | pro | Agents | L: ours ~718 lines: editing | `memory-panel` (ours: `agents/`) |
| ✅ | high | Model Router | pro | Agents | L: ours ~945 lines | `model-router` (ours: `agents/`) |
| ✅ | high | Parallel Attempts | pro | Agents | M: ours ~408 lines: chart/timeline, live updates | `parallel-attempts` (ours: `agents/`) |
| ✅ | high | Permission Request | pro | Agents | M: ours ~560 lines | `permission-request` (ours: `agents/`) |
| ✅ | high | Petri Net | pro | Agents | L: ours ~690 lines: diagram layout | `petri-net` (ours: `agents/`) |
| ✅ | high | Plan vs Actual | pro | Agents | M: ours ~530 lines: chart/timeline | `plan-vs-actual` (ours: `agents/`) |
| ✅ | high | Prompt History | pro | Agents | L: ours ~618 lines: diagram layout, editing | `prompt-history` (ours: `agents/`) |
| ✅ | high | Rate Limit Planner | pro | Agents | XL: ours ~1144 lines: drag, chart/timeline | `rate-limit-planner` (ours: `agents/`) |
| ✅ | high | Reasoning Summary | pro | Agents | L: ours ~741 lines: chart/timeline | `reasoning-summary` (ours: `agents/`) |
| ✅ | high | Repo Map | pro | Agents | L: ours ~672 lines: diagram layout, editing | `repo-map` (ours: `agents/`) |
| ✅ | high | Rerank List | pro | Agents | M: ours ~560 lines | `rerank-list` (ours: `agents/`) |
| ✅ | high | Response Stream | pro | Agents | M: ours ~522 lines: live updates | `response-stream` (ours: `agents/`) |
| ✅ | high | Review Center | pro | Agents | XL: ours ~1271 lines: editing | `review-center` (ours: `agents/`) |
| ✅ | high | Rewind Branches | pro | Agents | L: ours ~740 lines: diagram layout | `rewind-branches` (ours: `agents/`) |
| ✅ | high | Root Cause Tree | pro | Agents | L: ours ~726 lines: diagram layout | `root-cause-tree` (ours: `agents/`) |
| ✅ | high | Run Controls | pro | Agents | L: ours ~668 lines | `run-controls` (ours: `agents/`) |
| ✅ | high | Run Transit | pro | Agents | M: ours ~323 lines: chart/timeline | `run-transit` (ours: `agents/`) |
| ✅ | high | Run Window | pro | Agents | M: ours ~487 lines: drag | `run-window` (ours: `agents/`) |
| ✅ | high | Running Now | pro | Agents | M: ours ~465 lines: chart/timeline, live updates | `running-now` (ours: `agents/`) |
| ✅ | high | Scheduled Runs | pro | Agents | XL: ours ~1058 lines: calendar | `scheduled-runs` (ours: `agents/`) |
| ✅ | high | Self-Review Loop | pro | Agents | M: ours ~537 lines | `self-review-loop` (ours: `agents/`) |
| ✅ | high | Source Map | pro | Agents | L: ours ~742 lines: typing | `source-map` (ours: `agents/`) |
| ✅ | high | Taint Flow | pro | Agents | L: ours ~663 lines: diagram layout | `taint-flow` (ours: `agents/`) |
| ✅ | high | Threat Model | pro | Agents | L: ours ~808 lines: diagram layout | `threat-model` (ours: `agents/`) |
| ✅ | high | Token Budget | pro | Agents | M: ours ~315 lines: chart/timeline | `token-budget` (ours: `agents/`) |
| ✅ | high | Token Flow | pro | Agents | L: ours ~892 lines: diagram layout | `token-flow` (ours: `agents/`) |
| ✅ | high | Tool Access Map | pro | Agents | L: ours ~748 lines: live updates | `tool-access-map` (ours: `agents/`) |
| ✅ | high | Tool Activity | pro | Agents | M: ours ~368 lines | `tool-activity` (ours: `agents/`) |
| ✅ | high | Tool Call Card | free | Agents | L: ours ~938 lines: live updates | `tool-call-card` (ours: `agents/`) |
| ✅ | high | Tool Calls Network | pro | Agents | XL: ours ~1221 lines: diagram layout, chart/timeline | `tool-calls-network` (ours: `agents/`) |
| ✅ | high | Trace Waterfall | pro | Agents | L: ours ~918 lines: chart/timeline, live updates | `trace-waterfall` (ours: `agents/`) |
| ✅ | high | Voice Session | pro | Agents | XL: ours ~1092 lines: live updates, audio waves | `voice-session` (ours: `agents/`) |
| ✅ | high | Workflow Run Timeline | pro | Agents | L: ours ~667 lines: chart/timeline | `workflow-run-timeline` (ours: `agents/`) |
| ✅ | high | Button | free | Buttons | M: ours ~376 lines | `button` (ours: `buttons/`) |
| ✅ | high | Icon Button | free | Buttons | S: ours ~195 lines: floating layer | `icon-button` (ours: `buttons/`) |
| ✅ | high | Reaction Bar | free | Buttons | S: ours ~220 lines | `reaction-bar` (ours: `buttons/`) |
| ✅ | high | Toggle Group | free | Buttons | S: ours ~290 lines | `toggle-group` (ours: `buttons/`) |
| ✅ | high | Card | free | Cards | S: ours ~197 lines | `card` (ours: `cards/`) |
| ✅ | high | Email Draft | free | Cards | L: ours ~735 lines: editing | `email-draft` (ours: `cards/`) |
| ✅ | high | Project Card | pro | Cards | M: ours ~570 lines | `project-card` (ours: `cards/`) |
| ✅ | high | Smart Recommendation | free | Cards | M: ours ~518 lines: editing | `smart-recommendation` (ours: `cards/`) |
| ✅ | high | Tips Panel | free | Cards | M: ours ~312 lines | `tips-panel` (ours: `cards/`) |
| ✅ | high | AI Answer | pro | Chat | L: ours ~761 lines: live updates | `ai-answer` (ours: `chat/`) |
| ✅ | high | Chat Composer | pro | Chat | L: ours ~693 lines: audio waves | `chat-composer` (ours: `chat/`) |
| ✅ | high | Cited Answer | pro | Chat | M: ours ~597 lines | `cited-answer` (ours: `chat/`) |
| ✅ | high | Comment Thread | free | Chat | M: ours ~541 lines | `comment-thread` (ours: `chat/`) |
| ✅ | high | Comments Panel | pro | Chat | M: ours ~469 lines: editing | `comments-panel` (ours: `chat/`) |
| ✅ | high | Message Actions | free | Chat | L: ours ~696 lines: chart/timeline | `message-actions` (ours: `chat/`) |
| ✅ | high | Model Picker | pro | Chat | L: ours ~782 lines: chart/timeline, floating layer | `model-picker` (ours: `chat/`) |
| ✅ | high | Thinking Loader | free | Chat | M: ours ~405 lines | `thinking-loader` (ours: `agents/`) |
| ✅ | high | Thinking State | pro | Chat | M: ours ~366 lines: live updates | `thinking-state` (ours: `chat/`) |
| ✅ | high | Writing Assistant | pro | Chat | M: ours ~531 lines: live updates, audio waves | `writing-assistant` (ours: `chat/`) |
| ✅ | high | Avatar | free | Data display | M: ours ~429 lines | `avatar` (ours: `data-display/`) |
| ✅ | high | Badge | free | Data display | S: ours ~210 lines: live updates | `badge` (ours: `data-display/`) |
| ✅ | high | Breakdown Chart | pro | Data display | L: ours ~680 lines: chart/timeline | `breakdown-chart` (ours: `data-display/`) |
| ✅ | high | Calendar | pro | Data display | L: ours ~796 lines: calendar | `calendar` (ours: `data-display/`) |
| ✅ | high | Change Summary | free | Data display | S: ours ~213 lines | `change-summary` (ours: `data-display/`) |
| ✅ | high | Compact Breakdown | pro | Data display | M: ours ~381 lines: chart/timeline | `compact-breakdown` (ours: `data-display/`) |
| ✅ | high | Data Table | pro | Data display | L: ours ~911 lines: editing | `data-table` (ours: `data-display/`) |
| ✅ | high | Experiment Card | pro | Data display | M: ours ~548 lines: chart/timeline | `experiment-card` (ours: `data-display/`) |
| ✅ | high | Hover Card | free | Data display | M: ours ~424 lines: keyboard | `hover-card` (ours: `data-display/`) |
| ✅ | high | Inference Trace | pro | Data display | M: ours ~333 lines: chart/timeline, live updates | `inference-trace` (ours: `data-display/`) |
| ✅ | high | KPI Chart | pro | Data display | M: ours ~333 lines: chart/timeline, floating layer | `kpi-chart` (ours: `data-display/`) |
| ✅ | high | Metering Chart | pro | Data display | M: ours ~440 lines: chart/timeline, live updates | `metering-chart` (ours: `data-display/`) |
| ✅ | high | Model Fit | pro | Data display | M: ours ~352 lines | `model-fit` (ours: `data-display/`) |
| ✅ | high | Model Pull | pro | Data display | M: ours ~486 lines: chart/timeline | `model-pull` (ours: `data-display/`) |
| ✅ | high | Model Usage | pro | Data display | M: ours ~539 lines: chart/timeline | `model-usage` (ours: `data-display/`) |
| ✅ | high | Resizable | free | Data display | M: ours ~435 lines: drag, keyboard | `resizable` (ours: `data-display/`) |
| ✅ | high | Scroll Area | free | Data display | M: ours ~344 lines: drag, chart/timeline | `scroll-area` (ours: `data-display/`) |
| ✅ | high | Separator | free | Data display | S: ours ~99 lines | `separator` (ours: `data-display/`) |
| ✅ | high | Stat Card | pro | Data display | M: ours ~415 lines: chart/timeline | `stat-card` (ours: `data-display/`) |
| ✅ | high | Token Forecast | pro | Data display | L: ours ~616 lines: calendar | `token-forecast` (ours: `data-display/`) |
| ✅ | high | Tree View | free | Data display | M: ours ~482 lines: diagram layout, typing | `tree-view` (ours: `data-display/`) |
| ✅ | high | Trend Chart | pro | Data display | M: ours ~522 lines: chart/timeline, floating layer | `trend-chart` (ours: `data-display/`) |
| ✅ | high | Usage Meter | pro | Data display | L: ours ~710 lines: editing | `usage-meter` (ours: `data-display/`) |
| ✅ | high | Decision Inbox | free | Feedback | S: ours ~296 lines | `decision-inbox` (ours: `feedback/`) |
| ✅ | high | Dialog | free | Feedback | L: ours ~710 lines: floating layer | `dialog` (ours: `feedback/`) |
| ✅ | high | Empty State | free | Feedback | S: ours ~94 lines | `empty-state` (ours: `feedback/`) |
| ✅ | high | Notification Stack | free | Feedback | M: ours ~344 lines | `notification-stack` (ours: `feedback/`) |
| ✅ | high | Progress Tracker | free | Feedback | S: ours ~276 lines: chart/timeline | `progress-tracker` (ours: `feedback/`) |
| ✅ | high | Setup Guide | pro | Feedback | S: ours ~281 lines: chart/timeline | `setup-guide` (ours: `feedback/`) |
| ✅ | high | Skeleton | free | Feedback | S: ours ~99 lines | `skeleton` (ours: `feedback/`) |
| ✅ | high | Spinner | free | Feedback | S: ours ~42 lines: live updates | `spinner` (ours: `feedback/`) |
| ✅ | high | Toaster | pro | Feedback | L: ours ~708 lines | `toaster` (ours: `feedback/`) |
| ✅ | high | Tooltip | free | Feedback | M: ours ~363 lines: keyboard | `tooltip` (ours: `feedback/`) |
| ✅ | high | Billing Schedule | pro | Inputs | L: ours ~924 lines: live updates | `billing-schedule` (ours: `inputs/`) |
| ✅ | high | Checkbox | free | Inputs | S: ours ~224 lines | `checkbox` (ours: `inputs/`) |
| ✅ | high | Color Picker | free | Inputs | L: ours ~799 lines | `color-picker` (ours: `inputs/`) |
| ✅ | high | Combobox | pro | Inputs | L: ours ~631 lines: keyboard | `combobox` (ours: `inputs/`) |
| ✅ | high | Date Picker | free | Inputs | L: ours ~617 lines: calendar, keyboard | `date-picker` (ours: `inputs/`) |
| ✅ | high | Date Range Picker | pro | Inputs | L: ours ~677 lines: calendar, keyboard | `date-range-picker` (ours: `inputs/`) |
| ✅ | high | Dropzone | pro | Inputs | M: ours ~552 lines: drag, typing | `dropzone` (ours: `inputs/`) |
| ✅ | high | Filter Menu | free | Inputs | M: ours ~441 lines: keyboard | `filter-menu` (ours: `inputs/`) |
| ✅ | high | Form Field | free | Inputs | S: ours ~180 lines | `form-field` (ours: `inputs/`) |
| ✅ | high | Integration Settings | pro | Inputs | L: ours ~646 lines: chart/timeline | `integration-settings` (ours: `inputs/`) |
| ✅ | high | Number Input | free | Inputs | M: ours ~557 lines | `number-input` (ours: `inputs/`) |
| ✅ | high | OTP Input | free | Inputs | L: ours ~714 lines | `otp-input` (ours: `inputs/`) |
| ✅ | high | Prompt Library | pro | Inputs | M: ours ~572 lines: typing | `prompt-library` (ours: `inputs/`) |
| ✅ | high | Rating | free | Inputs | M: ours ~379 lines | `rating` (ours: `inputs/`) |
| ✅ | high | Select | free | Inputs | M: ours ~511 lines: typing | `select` (ours: `inputs/`) |
| ✅ | high | Stepper Form | pro | Inputs | L: ours ~895 lines | `stepper-form` (ours: `inputs/`) |
| ✅ | high | Switch | free | Inputs | S: ours ~187 lines | `switch` (ours: `inputs/`) |
| ✅ | high | Tag Input | free | Inputs | M: ours ~465 lines: editing | `tag-input` (ours: `inputs/`) |
| ✅ | high | Text Area | free | Inputs | M: ours ~408 lines: keyboard | `text-area` (ours: `inputs/`) |
| ✅ | high | Text Field | free | Inputs | M: ours ~480 lines | `text-field` (ours: `inputs/`) |
| ✅ | high | Time Picker | free | Inputs | L: ours ~710 lines: typing | `time-picker` (ours: `inputs/`) |
| ✅ | high | Breadcrumb | free | Navigation | M: ours ~492 lines: floating layer | `breadcrumb` (ours: `navigation/`) |
| ✅ | high | Command Menu | pro | Navigation | M: ours ~433 lines: keyboard | `command-menu` (ours: `navigation/`) |
| ✅ | high | Context Menu | free | Navigation | L: ours ~815 lines: keyboard, floating layer | `context-menu` (ours: `navigation/`) |
| ✅ | high | Dropdown Menu | free | Navigation | L: ours ~793 lines: keyboard, typing, floating layer | `dropdown-menu` (ours: `navigation/`) |
| ✅ | high | Integration Picker | pro | Navigation | L: ours ~679 lines: floating layer | `integration-picker` (ours: `navigation/`) |
| ✅ | high | Pagination | free | Navigation | M: ours ~312 lines | `pagination` (ours: `navigation/`) |
| ✅ | high | Popover | free | Navigation | M: ours ~368 lines | `popover` (ours: `navigation/`) |
| ✅ | high | Profile Menu | free | Navigation | M: ours ~320 lines: floating layer | `profile-menu` (ours: `navigation/`) |
| ✅ | high | Segmented Control | free | Navigation | M: ours ~543 lines: drag | `segmented-control` (ours: `navigation/`) |
| ✅ | high | Code Block | free | Text | M: ours ~440 lines | `code-block` (ours: `text/`) |
| ✅ | high | Kbd | free | Text | S: ours ~182 lines: keyboard | `kbd` (ours: `text/`) |
| ❌ | high | Agent Cursors | pro | Agents | L: ours ~949 lines: live updates, typing, editing | `agent-cursors` (ours: `agents/`); not planned: code kept, hidden (`hidden: true` in meta) |
| ❌ | high | Agent Finder | pro | Agents | XL: ours ~1093 lines | `agent-finder` (ours: `agents/`); not planned: code kept, hidden (`hidden: true` in meta) |
| ❌ | high | Mail Compose | pro | Agents | XL: ours ~1165 lines: typed draft with variable pills, link chips, contact picker | `mail-compose` (ours: `agents/`); not planned: code kept, hidden (`hidden: true` in meta) |

## Blocks

Priority **high**. Nothing left to build.

| Done | Priority | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| ✅ | high | Agent Ops Sidebar | pro | Sidebars | L: ours ~673 lines: pinned agents with switches, 24-hour chart | `agent-ops-sidebar` (ours: `blocks/`) |
| ✅ | high | Automation Sidebar | pro | Sidebars | M: ours ~552 lines: pinned workflows with run history | `automation-sidebar` (ours: `blocks/`) |
| ✅ | high | Platform Sidebar | pro | Sidebars | M: ours ~564 lines: environments and GPU hours | `platform-sidebar` (ours: `blocks/`) |
| ✅ | high | Research Sidebar | pro | Sidebars | M: ours ~547 lines: project tree, sources and model | `research-sidebar` (ours: `blocks/`) |
| ✅ | high | Support Sidebar | pro | Sidebars | L: ours ~645 lines: views, channels, team and reply times | `support-sidebar` (ours: `blocks/`) |
| ✅ | high | Agent Overview | pro | Agents | S: ours ~53 lines: composes six agent chart cards | `agent-overview` (ours: `blocks/`) |
| ✅ | high | Live Session | pro | Agents | M: ours ~353 lines: conversation, plan and context linked by selection | `live-session` (ours: `blocks/`) |
| ✅ | high | Mission Control | pro | Agents | XL: ours ~1183 lines: curve, fleet tree and inbox sharing one filter | `mission-control` (ours: `blocks/`) |
| ✅ | high | Mission Timeline | pro | Agents | L: ours ~617 lines: curve, agent lanes and inbox sharing one filter | `mission-timeline` (ours: `blocks/`) |
| ✅ | high | Run Inspector | pro | Agents | L: ours ~640 lines: live tree with per-card call bars, connectors follow resize | `run-inspector` (ours: `blocks/`) |
| ✅ | high | Workflow Monitor | pro | Agents | M: ours ~596 lines: browser with gliding cursor plus live log lanes | `workflow-monitor` (ours: `blocks/`) |
| ✅ | high | KPI Board | pro | Analytics | M: ours ~534 lines: animated charts, rolling numbers, range switch | `kpi-board` (ours: `blocks/`) |
| ✅ | high | Metrics Dashboard | pro | Analytics | M: ours ~476 lines: built from Stat Card and Trend Chart | `metrics-dashboard` (ours: `blocks/`) |
| ✅ | high | Revenue Chat | pro | Analytics | L: ours ~850 lines: chat with charts, brush-select on a chart | `revenue-chat` (ours: `blocks/`) |
| ✅ | high | Invoice & Credit Note | pro | Billing | M: ours ~561 lines: stacked sheets, line selection, amounts | `invoice-credit` (ours: `blocks/`) |
| ✅ | high | Agent Gallery | pro | Feature sections | M: ours ~469 lines: panels gliding open by width | `agent-gallery` (ours: `blocks/`) |
| ✅ | high | App Directory | pro | Integrations | M: ours ~521 lines: categories, filters, connect flow | `app-directory` (ours: `blocks/`) |
| ✅ | high | Pricing Plans | pro | Pricing | M: ours ~535 lines: period switch, three cards, rolling prices | `pricing-plans` (ours: `blocks/`) |
| ✅ | high | Client Context | pro | Productivity | XL: ours ~1183 lines: KPI sparklines, context timeline, notes and files | `client-context` (ours: `blocks/`) |
| ✅ | high | Task Board | pro | Productivity | XL: ours ~1009 lines: kanban drag and drop, detail panel, filters | `task-board` (ours: `blocks/`) |
| ✅ | high | Logo Marquee | free | Social proof | M: ours ~521 lines: rAF loop with inertia scrub | `logo-marquee` (ours: `blocks/`) |
| ✅ | high | Testimonial Wall | free | Social proof | L: ours ~608 lines: multi-column rAF loops with inertia | `testimonial-wall` (ours: `blocks/`) |

## Illustrations

Priority **medium**. Nothing left to build.

| Done | Priority | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| ✅ | medium | Screen Reveal | pro | Product scenes | M: ours ~448 lines: app screens revealed under a moving camera | `screen-reveal` (ours: `illustrations/`) |
| ✅ | medium | Agent Team | free | Card illustrations | M: ours ~392 lines: typed prompt branching into agent cards | `agent-team` (ours: `illustrations/`) |
| ✅ | medium | Cover Flow | free | Card illustrations | L: ours ~681 lines: 3D carousel with spring, drag and flick | `cover-flow` (ours: `illustrations/`) |
| ✅ | medium | Empty Calendar | free | Card illustrations | S: ours ~154 lines: card stack fanning on hover | `empty-calendar` (ours: `illustrations/`) |
| ✅ | medium | Enrichment Orbit | free | Card illustrations | S: ours ~127 lines: CSS orbits | `enrichment-orbit` (ours: `illustrations/`) |
| ✅ | medium | Frost Cloud | free | Card illustrations | M: ours ~358 lines: character that blinks and follows the pointer | `frost-cloud` (ours: `illustrations/`) |
| ✅ | medium | Ghosted Chat | free | Card illustrations | S: ours ~276 lines: bubbles, shine, hover reply | `ghosted-chat` (ours: `illustrations/`) |
| ✅ | medium | Glass Folder | pro | Card illustrations | S: ours ~157 lines: frosted pocket tips on hover | `glass-folder` (ours: `illustrations/`) |
| ✅ | medium | Glow Cloud | free | Card illustrations | S: ours ~179 lines: sibling of Frost Cloud | `glow-cloud` (ours: `illustrations/`) |
| ✅ | medium | Integration Grid | free | Card illustrations | S: ours ~224 lines: static honeycomb with hover | `integration-grid` (ours: `illustrations/`) |
| ✅ | medium | Layer Stack | free | Card illustrations | M: ours ~326 lines: isometric layers, autoplaying list | `layer-stack` (ours: `illustrations/`) |
| ✅ | medium | Lead Sourcing | free | Card illustrations | S: ours ~187 lines: tiles with a shine along a line | `lead-sourcing` (ours: `illustrations/`) |
| ✅ | medium | Logo Cluster | free | Card illustrations | S: ours ~212 lines: logos bounce out, ring turns | `logo-cluster` (ours: `illustrations/`) |
| ✅ | medium | Model Orbit | free | Card illustrations | M: ours ~436 lines: slanted ring, drag with inertia, sparks | `model-orbit` (ours: `illustrations/`) |
| ✅ | medium | Model Wheel | free | Card illustrations | M: ours ~312 lines: 3D drum, spring snap, drag and flick | `model-wheel` (ours: `illustrations/`) |
| ✅ | medium | Outreach Branches | pro | Card illustrations | S: ours ~212 lines: pulses down three lines | `outreach-branches` (ours: `illustrations/`) |
| ✅ | medium | Side Folder | free | Card illustrations | S: ours ~141 lines: pocket swings open on hover | `side-folder` (ours: `illustrations/`) |
| ✅ | medium | Tab Overload | free | Card illustrations | S: ours ~147 lines: windows with hover highlight | `tab-overload` (ours: `illustrations/`) |
| ✅ | medium | Team Invite | free | Card illustrations | S: ours ~249 lines: one CSS loop | `team-invite` (ours: `illustrations/`) |
| ✅ | medium | DACH Region | free | Maps | L: ours ~690 lines: SVG map data for six regions, border band, menu | `region-dach` (ours: `illustrations/`) |
| ✅ | medium | World Map Continental | pro | Maps | L: ours ~631 lines: world SVG, coastline band per continent, menu | `world-map` (ours: `illustrations/`) |
| ✅ | medium | Agent Mode | pro | Product scenes | M: ours ~311 lines: cursor glide, pill state, drifting gradient | `agent-mode` (ours: `illustrations/`) |
| ✅ | medium | Glow Keyboard | pro | Product scenes | L: ours ~855 lines: glass keyboard, typing demo, wave per key | `glow-keyboard` (ours: `illustrations/`) |
| ✅ | medium | Inspect Agent Card | pro | Product scenes | M: ours ~447 lines: tilted card with design-tool overlays | `inspect-agent-card` (ours: `illustrations/`) |
| ✅ | medium | Inspect Composer | pro | Product scenes | M: ours ~406 lines: tilted composer with design-tool overlays | `inspect-composer` (ours: `illustrations/`) |
| ✅ | medium | Integration Beam | free | Product scenes | L: ours ~740 lines: curved beams, pulses, layout morph | `integration-beam` (ours: `illustrations/`) |
| ✅ | medium | Integration Flow | pro | Product scenes | M: ours ~488 lines: pills on an arc, beam to hub | `integration-flow` (ours: `illustrations/`) |
| ✅ | medium | Model Menu | pro | Product scenes | S: ours ~197 lines: gliding highlight in a model list | `model-menu` (ours: `illustrations/`) |
| ✅ | medium | Progress Pill | pro | Product scenes | M: ours ~317 lines: pill with shimmer bar and glow | `progress-pill` (ours: `illustrations/`) |
| ✅ | medium | Project Flow | pro | Product scenes | M: ours ~565 lines: build-up sequence, dragging hand | `project-flow` (ours: `illustrations/`) |
| ✅ | medium | Voice Capture | pro | Product scenes | S: ours ~276 lines: loudness bars, timer, glow | `voice-capture` (ours: `illustrations/`) |
| ✅ | medium | Voice Orb | pro | Product scenes | M: ours ~461 lines: canvas dot sphere with four states | `voice-orb` (ours: `illustrations/`) |

## Motion

Priority **medium**. Nothing left to build.

| Done | Priority | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| ✅ | medium | Apricot Gradient | pro | Backgrounds | M: ours ~473 lines: WebGL shader with colour regulator | `apricot-gradient` (ours: `motion/`) |
| ✅ | medium | Gradient Floor | pro | Backgrounds | S: ours ~148 lines: two blurred drifting layers | `gradient-floor` (ours: `motion/`) |
| ✅ | medium | Grid Background | free | Backgrounds | S: ours ~163 lines: drifting grid with reveal mask | `grid-background` (ours: `motion/`) |
| ✅ | medium | Iris Gradient | pro | Backgrounds | S: ours ~42 lines: WebGL shader with colour regulator | `iris-gradient` (ours: `motion/`) |
| ✅ | medium | Lagoon Gradient | pro | Backgrounds | S: ours ~42 lines: WebGL shader with colour regulator | `lagoon-gradient` (ours: `motion/`) |
| ✅ | medium | Tilt Card | pro | Hover | S: ours ~134 lines: pointer tilt with glare and spring back | `tilt-card` (ours: `motion/`) |
| ✅ | medium | Shimmer Loader | free | Loaders | S: ours ~107 lines: shared viewport-pinned shimmer | `shimmer-loader` (ours: `motion/`) |
| ✅ | medium | Number Ticker | free | Numbers | S: ours ~217 lines: rolling digit columns | `number-ticker` (ours: `motion/`) |
| ✅ | medium | Gradient Text | pro | Text | S: ours ~135 lines: gradient blobs clipped to text | `gradient-text` (ours: `motion/`) |
| ✅ | medium | Text Reveal | free | Text | S: ours ~140 lines: staggered blur-in on view | `text-reveal` (ours: `motion/`) |
| ✅ | medium | Blur Crossfade | pro | Transitions | S: ours ~124 lines: blur swap while the box glides to the new size | `blur-crossfade` (ours: `motion/`) |

## Screens

Priority **low**. Nothing left to build.

| Done | Priority | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| ✅ | low | App Shell Floating | pro | App screens | S: ours ~18 lines: layout of `app-shell` | `app-shell-floating` (ours: `screens/`) |
| ✅ | low | App Shell Island | pro | App screens | S: ours ~18 lines: layout of `app-shell` | `app-shell-island` (ours: `screens/`) |
| ✅ | low | Agent / Coordination | pro | App screens | XL: ours ~1160 lines: task board per agent with drag and dependencies | `agent-coordination` (ours: `screens/`) |
| ✅ | low | Pull Requests / List | pro | App screens | L: ours ~691 lines: list with a stacked-branch graph | `pull-requests` (ours: `screens/`) |
| ✅ | low | Agent / Decisions | pro | App screens | XL: ours ~1587 lines: queue of approvals: mail, code, design, contract, budget | `decisions` (ours: `screens/`) |
| ✅ | low | App Shell Inset | pro | App screens | XL: ours ~6300 lines: collapsible sidebar with chat menus, pin and drag, apps rail, resizable work area with editable document, sheet and folder, 34 props; base of every screen | `app-shell` (ours: `screens/`) |
| ✅ | low | Accounts / Database | pro | App screens | L: ours ~634 lines: airy table with Filter Menu | `accounts-database` (ours: `screens/`) |
| ✅ | low | Agent / Activity | pro | App screens | L: ours ~676 lines: day-grouped step log with undo | `agent-activity` (ours: `screens/`) |
| ✅ | low | Agent / Agents | pro | App screens | L: ours ~833 lines: agent cards, side panel, mark drawn as you type | `agents` (ours: `screens/`) |
| ✅ | low | Agent / Executions | pro | App screens | L: ours ~892 lines: run waterfall on shared timeline, side panel | `agent-executions` (ours: `screens/`) |
| ✅ | low | Agent / Guardrails | pro | App screens | L: ours ~848 lines: rules list, live one-minute lane, approvals | `agent-guardrails` (ours: `screens/`) |
| ✅ | low | Agent / HQ | pro | App screens | M: ours ~565 lines: mostly composes Agent Board, Stat Card, Trend Chart | `agent-hq` (ours: `screens/`) |
| ✅ | low | Agent / Inbox | pro | App screens | XL: ours ~1356 lines: one-question-at-a-time flow, 21 props, many shortcuts | `inbox` (ours: `screens/`) |
| ✅ | low | Agent / Inbox Board | pro | App screens | L: ours ~638 lines: three-column board with side panel | `agent-inbox-board` (ours: `screens/`) |
| ✅ | low | Agent / Investigation | pro | App screens | M: ours ~526 lines: composes Agent Branches plus findings and fix | `agent-investigation` (ours: `screens/`) |
| ✅ | low | Agent / Memory | pro | App screens | L: ours ~929 lines: grouped memories with provenance and approvals | `agent-memory` (ours: `screens/`) |
| ✅ | low | Agent / Model Usage | pro | App screens | XL: ours ~956 lines: KPI strip, Trend Chart, model table | `agent-analytics` (ours: `screens/`) |
| ✅ | low | Agent / Orchestration | pro | App screens | XL: ours ~2652 lines: pan/zoom canvas tree, live trace panel, roving focus | `agent-orchestration` (ours: `screens/`) |
| ✅ | low | Agent / Permissions | pro | App screens | L: ours ~712 lines: preset choice, app list, per-app actions | `agent-permissions` (ours: `screens/`) |
| ✅ | low | Agent / Releases | pro | App screens | L: ours ~718 lines: staged rollout, gates, prompt diff | `agent-releases` (ours: `screens/`) |
| ✅ | low | Agent / Roadmap | pro | App screens | S: ours ~265 lines: composes Agent Roadmap plus filters | `agents-roadmap` (ours: `screens/`) |
| ✅ | low | Agent / Run Detail | pro | App screens | L: ours ~638 lines: step bars on a time axis, in/out panels | `agent-run-detail` (ours: `screens/`) |
| ✅ | low | Agent / Schedules | pro | App screens | XL: ours ~997 lines: live time line with run marks, schedule list | `agent-schedules` (ours: `screens/`) |
| ✅ | low | Agent / Skills | pro | App screens | XL: ours ~1056 lines: skill cards with switches, discover, detail | `agent-skills` (ours: `screens/`) |
| ✅ | low | Agent / Step Inspector | pro | App screens | XL: ours ~1130 lines: per-item in/out, Ask why, re-run | `agent-step-inspector` (ours: `screens/`) |
| ✅ | low | Agent / Tasks | pro | App screens | XL: ours ~1061 lines: grouped task list, detail panel, 19 props | `agent-tasks` (ours: `screens/`) |
| ✅ | low | Agent / Thread | pro | App screens | XL: ours ~3046 lines: chat with task/decision cards, folded tools, reconnect; 30 props | `agent-thread` (ours: `screens/`) |
| ✅ | low | Agent / Tool Calls | pro | App screens | XL: ours ~2333 lines: tool org chart, failure handling, call table | `agent-tool-calls` (ours: `screens/`) |
| ✅ | low | Agent / Usage | pro | App screens | L: ours ~907 lines: cumulative spend vs budget chart, breakdowns | `agent-usage` (ours: `screens/`) |
| ✅ | low | Agent / Workload | pro | App screens | M: ours ~530 lines: hour-by-agent activity map, live hour | `agent-workload` (ours: `screens/`) |
| ✅ | low | Agent Run / Handoffs | pro | App screens | M: ours ~465 lines: composes Handoff Swimlanes | `agent-handoffs` (ours: `screens/`) |
| ✅ | low | AI Chat / Agent Run | pro | App screens | XL: ours ~1877 lines: chat plus per-agent dot-grid step views | `ai-chat-agents` (ours: `screens/`) |
| ✅ | low | AI Chat / Agents | pro | App screens | L: ours ~720 lines: composes chat parts plus a brief form | `agent-chat` (ours: `screens/`) |
| ✅ | low | AI Chat / Double Sidebar | pro | App screens | M: ours ~479 lines: double sidebar; needs Agent / Thread | `agent-chat-rail` (ours: `screens/`) |
| ✅ | low | AI Chat / Fix Connection | pro | App screens | L: ours ~692 lines: chat plus step-by-step connection checks | `ai-chat-connection` (ours: `screens/`) |
| ✅ | low | AI Chat / Overview | pro | App screens | M: ours ~512 lines: start page plus activity and usage widgets | `assistant-overview` (ours: `screens/`) |
| ✅ | low | AI Chat / Progress | pro | App screens | M: ours ~577 lines: chat plus progress side panel | `agent-chat-progress` (ours: `screens/`) |
| ✅ | low | AI Chat / Revenue Analyst | pro | App screens | L: ours ~873 lines: chat answering with KPI cards and charts | `ai-chat-revenue` (ours: `screens/`) |
| ✅ | low | AI Chat / Run | pro | App screens | L: ours ~878 lines: composes Agent Plan, Tool Call Card, Approval Card, Inline Diff | `agent-run` (ours: `screens/`) |
| ✅ | low | AI Chat / Spend Planner | pro | App screens | M: ours ~513 lines: spend charts plus a three-lever savings model | `ai-chat-spend` (ours: `screens/`) |
| ✅ | low | AI Chat / Start | pro | App screens | L: ours ~733 lines: greeting, Chat Composer, suggestions | `assistant-home` (ours: `screens/`) |
| ✅ | low | AI Chat / Workflow Builder | pro | App screens | XL: ours ~2494 lines: chat plus workflow canvas with test runs | `ai-chat-workflow` (ours: `screens/`) |
| ✅ | low | AI Search / Prompt Explorer | pro | App screens | XL: ours ~990 lines: gradient hero, keyword tables | `prompt-explorer` (ours: `screens/`) |
| ✅ | low | AI Search / Regions | pro | App screens | XL: ours ~1399 lines: world choropleth map plus ranking | `brand-regions` (ours: `screens/`) |
| ✅ | low | Analytics | pro | App screens | L: ours ~679 lines: Stat Card and Trend Chart composition | `analytics` (ours: `screens/`) |
| ✅ | low | App Shell Flat | pro | App screens | S: ours ~21 lines: flat variant of App Shell | `app-shell-flat` (ours: `screens/`) |
| ✅ | low | CRM | pro | App screens | M: ours ~524 lines: Data Table plus pipeline view tabs | `crm` (ours: `screens/`) |
| ✅ | low | Evals | pro | App screens | XL: ours ~965 lines: KPI Chart and Inline Diff plus test table | `evals` (ours: `screens/`) |
| ✅ | low | Folders / Detail | pro | App screens | S: ours ~216 lines: breadcrumbs, file cards, empty state | `folder` (ours: `screens/`) |
| ✅ | low | Folders / Overview | pro | App screens | L: ours ~759 lines: tabs, search, sort, grid/list toggle | `files` (ours: `screens/`) |
| ✅ | low | Integrations | pro | App screens | M: ours ~506 lines: app directory with connect states | `integrations` (ours: `screens/`) |
| ✅ | low | Kanban Board | pro | App screens | XL: ours ~1476 lines: drag between columns, list view, filters | `kanban` (ours: `screens/`) |
| ✅ | low | Mail / Inbox | pro | App screens | XL: ours ~1008 lines: foldable groups, drafted replies, many shortcuts | `mail-inbox` (ours: `screens/`) |
| ✅ | low | Onboarding | pro | App screens | L: ours ~704 lines: multi-step setup plus checklist | `onboarding` (ours: `screens/`) |
| ✅ | low | Onboarding / Brand | pro | App screens | S: ours ~98 lines: form step on Onboarding / Website frame | `onboarding-brand` (ours: `screens/`) |
| ✅ | low | Onboarding / Ready | pro | App screens | S: ours ~177 lines: summary step on Onboarding / Website frame | `onboarding-ready` (ours: `screens/`) |
| ✅ | low | Onboarding / Tone | pro | App screens | M: ours ~312 lines: form plus test chat in that tone | `onboarding-tone` (ours: `screens/`) |
| ✅ | low | Onboarding / Website | pro | App screens | XL: ours ~1594 lines: URL chips plus live dashboard; base of other onboarding steps | `onboarding-website` (ours: `screens/`) |
| ✅ | low | Schedule | pro | App screens | XL: ours ~1012 lines: composes Calendar and Dialog | `schedule` (ours: `screens/`) |
| ✅ | low | Settings / Billing | pro | App screens | XL: ours ~1227 lines: plan, usage, pricing toggle, invoices | `settings-subscription` (ours: `screens/`) |
| ✅ | low | Settings / General | pro | App screens | S: ours ~196 lines: rows, context field, danger zone | `settings-general` (ours: `screens/`) |
| ✅ | low | Settings / Models | pro | App screens | L: ours ~820 lines: grouped model switches, endpoints, keys | `settings-models` (ours: `screens/`) |
| ✅ | low | Settings / Notifications | pro | App screens | S: ours ~199 lines: channel table, digest, quiet hours | `settings-notifications` (ours: `screens/`) |
| ✅ | low | Settings / Preferences | pro | App screens | M: ours ~534 lines: model pickers, tiles, memories | `settings-preferences` (ours: `screens/`) |
| ✅ | low | Settings / Privacy | pro | App screens | M: ours ~379 lines: switches, sessions, danger zone | `settings-privacy` (ours: `screens/`) |
| ✅ | low | Settings / Profile | pro | App screens | L: ours ~914 lines: settings sidebar and rows; base of other settings | `settings-profile` (ours: `screens/`) |
| ✅ | low | Settings / Security | pro | App screens | M: ours ~421 lines: domains, SSO rules, IP allowlist | `settings-security` (ours: `screens/`) |
| ✅ | low | Settings / Teams | pro | App screens | L: ours ~913 lines: members table, filters, bulk actions, teams | `settings-members` (ours: `screens/`) |
| ✅ | low | Workflow Builder | pro | App screens | XL: ours ~2264 lines: node canvas, drag from palette, curves, run playback | `workflow-builder` (ours: `screens/`) |
