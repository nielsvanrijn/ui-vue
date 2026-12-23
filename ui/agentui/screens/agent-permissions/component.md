# Agent / Permissions

What your agent may do without asking:

- One choice for everything: Careful, Balanced or Hands-off, with a line and a bar showing how many actions it does on its own, asks about or never does.
- The connected apps, each with its own small bar.
- Red lines that always ask or never happen.
- The app you open on the right: its actions grouped as Reads, Changes and Needs care, each with its own choice, plus a limit ("On its own up to 50 € – asks above") and what happened lately.

Our own build from the public docs and the rendered live page, inside the shared App Shell.

## Files

- `AgentPermissionsScreen.vue`: the screen.
- `LevelChoice.vue`: the choice button and its menu (On its own / Asks first / Never; a red line leaves out On its own and says why).
- `AppMark.vue`: app tile (logo on white, white logo on a brand tile, or a tinted icon; the first letter otherwise).
- `permissions.ts`: types, labels, `presetLevel()`, `SAMPLE_APPS`, `SAMPLE_RULES`.

## API

Props:

| Prop | Default | Notes |
| --- | --- | --- |
| `apps` | the 7 sample apps | |
| `rules: PermissionRule[]` | | |
| `defaultApp` | `'stripe'` | |
| `labels` | | |
| `workspace`, `user` | | |
| `loading`, `empty` | | |
| `onConnect` | | Without it, Connect app emits `navigate('Integrations')`. |
| `active` | | |

Emits:

- `change(rule)`: a preset or a group's choice emits this for every rule that moved.
- `preset(preset)`, `select(appId)`, `navigate(label)`.

How the presets set a rule:

- A read is always on its own.
- Careful asks before every change and never does what needs care.
- Balanced does changes on its own and asks about what needs care.
- Hands-off does everything on its own.
- Red lines (`locked`) are never touched.

The checked preset is the one most rules already follow. Picking it again puts back any actions changed by hand.

## Keyboard and accessibility

- The three presets are a `role="radiogroup"` with one Tab stop; the arrows pick.
- Every app is a button named with what the agent does there ("Gmail, alex@fieldwork.co: 3 on its own · asks before 1 · never 1").
- Every choice is a menu button named with its action and level.
- In a limit field, Enter saves and Esc puts the old amount back.
- A polite status line says what changed.

## Comparison with the original

Checked against the original's full-screen page (1440 × 848) in dark and light, with Stripe open. Intro, preset tiles and gliding thumb, the count line and its bar, the app rows with their mini bars and words, the red lines and the whole panel match position for position. Motion was compared frame by frame (the preset thumb, the bar segments, tile colours, the level menu) in dark and light.

## Open points

- The work-area tab shows Stripe's logo as a one-colour icon; the original draws the app's tile there (the shell only takes an Iconify name).
- Below 620px the original opens an app in the shell's sheet. Ours relies on the shell's own drawer below 900px.
- The level menu is the shared Dropdown Menu; the original also highlights the checked item when the menu opens by pointer.
- No per-rule Reset menu item; `defaultLevel` is kept on the rules for a host to use.
