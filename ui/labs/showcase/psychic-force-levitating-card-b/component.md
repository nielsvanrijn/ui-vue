# Levitating card · B

A deploy dock. A release leaves its row as a small token spinning in a disc of dust; an environment's socket pulls it in like gravity. Dropped, the token is pressed to a point of light and bursts out again, and the socket glows until the deploy is done.

```vue
<PsychicDeployDockB v-model="live" :releases="releases" :environments="environments" :action="deploy" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `{}` | Release id per environment id |
| `releases` | – | `{ id, version, title, meta? }[]`; `version` is on the token, so keep it short |
| `environments` | – | `{ id, name, icon?, color? }[]`, best with two to four |
| `action` | – | `(release, environment) => Promise`; the socket works until it settles, a rejection puts the previous release back |
| `color` | `#8b5cf6` | Any CSS colour for the force |
| `disabled` | `false` | |

Events: `deploy(release, environment)` on the drop, `failed(release, environment)` when `action` rejects.

## The effect

- Token: `lift`, kept up by two nested `PsychicForce` wrappers that fire by turns.
- Socket: an `aura` while the token is near, `focus` on the drop, a stronger `aura` while `action` runs and a `pulse` when it is live, in the environment's own colour. The token's shrink and pop are timed to the focus.

## Input and accessibility

- Drag the token (with a mouse, the whole row), or tap a release and then an environment.
- Keyboard: Enter on a release picks it, Tab to an environment moves the token there, Enter deploys, Escape puts it back. Steps and results are announced.
- With reduced motion the token moves directly and the force is a brief glow.
