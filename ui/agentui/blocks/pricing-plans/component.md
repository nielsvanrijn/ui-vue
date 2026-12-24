# Pricing Plans

A pricing section: heading, a monthly / yearly switch, up to three plan cards (four sit two by two) and collapsible details with integrations and features. Our own build from the original's public docs and its rendered preview (`tier: 'pro'`).

## API

- **Props:** `plans` (see `PricingPlan` in the component), `title` ("Choose your plan"), `subtitle`, `billing` / `defaultBilling` (`yearly`, `v-model:billing`), `open` / `defaultOpen` (details, true, `v-model:open`), `currency` (`$`, or a three-letter code to format with `Intl`).
- **Emits:** `select(plan, billing)` from a plan's button.
- A price that is not a number reads "Custom". The yearly option shows the biggest saving any plan gets and hides it when yearly isn't cheaper. The plan with a `badge` gets the dark button and an accent hairline.
- **Keyboard:** the switch is a radio group with one tab stop (arrows, Home, End); Enter / Space start a plan or toggle details. Hidden details are `inert`.

## Motion

The white chip slides to the chosen option and takes its width; after a switch every character of the price rolls in (520 ms, blur and 40% rise, as measured on the original). Details fold through a 0fr → 1fr grid row. Reduced motion turns these off.

## Checked against the original

Computed styles of every part were read from the original preview in light and dark and copied (sizes, colours, shadows, radii, transitions). Screenshots at the original's 1040px layout scaled to 0.706, side by side in both modes, match closely. The demo scales the block the same way.

The billing switch, price roll and details toggle were compared again through the browser's animation list in dark and light: thumb (380 ms), option colour (240 ms), digit roll (520 ms), chevron (320 ms) and details (460 ms / 280 ms) match the original. There is no entrance animation on either side.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: below a 760px preview both show the cards at full size without padding; heights match.

## Differences and open points

- Icons are Lucide (`eye`, `users`, `folder`, `check`, `minus`, `chevron-up`); the original draws its own 1.6px-stroke glyphs, so ours are a touch heavier.
- HubSpot is the Simple Icons mark in its brand colour; the other app tiles are `i-logos-*`.
- Hover colours of the dark button in light mode and the line under a "Custom" price ("Talk to us") are our own choice; the docs don't show them.
- The details toggle opens and closes all cards together, as on the original preview.
