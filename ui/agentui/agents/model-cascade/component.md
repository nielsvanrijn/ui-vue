# Model Cascade

A request tries the cheapest model first and climbs to the next tier until one is sure enough. Every tier keeps a strip with the requests it settled; the stats compare the cost and time with sending everything to one model.

Our own build from the public docs and the rendered page; no source was read. `cascade.ts` holds the types, the sums and the formats.

**Compared with the original** (Clean preview, dark at 1280, one full run over three tiers frame by frame; light and 390 looked at as well): the input card has the same size and place, and the steps come in the same order. The demo has our own tiers and requests.

**Checked on its own:** 180 requests, two that arrive right after each other, 560px wide, right to left, reduced motion, no requests, unmounting during a run.

**Differs**

- The cost of a person is left out of "Cost per 1k", as the original's numbers do.
- An empty cascade shows an inbox icon where the source's logo would be.

## Open points

- Uses `RollingText.vue` from Cache Flow.
