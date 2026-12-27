# Signature · A

A signature pad where the ink is alive. Draw with a pen, finger or mouse, or switch to typing your name; "Sign document" confirms.

```vue
<SignaturePadA title="Sign the lease" signer="Robin de Vries" @sign="save">
  By signing you agree to the rental terms.
</SignaturePadA>
```

## How the ink is used

One `InkSmoke` covers the pad, with a tiny element under the pen as its `target`.

- Writing: `drift` on that point, so threads of ink curl off the line as it is drawn.
- Signing: a `drop` where the pen was lifted, blooming behind the signature.
- Clearing: `vanish` on a copy of the signature, so the pad is free again right away.

The signature sits above the ink canvas and stays readable throughout.

## Props

| Prop | Default | |
| --- | --- | --- |
| `title` / `description` | `Your signature` / – | |
| `signer` | – | Name in the confirmation |
| `color` | fountain pen blue | Any CSS colour for the line and the ink |
| `typing` | `true` | Offer typing next to drawing; keep it on for keyboard users |
| `trail` | `0.8` | Ink that comes off the pen, 0–1 |
| `locale` | `en` | For the time of signing |
| `hint`, `drawLabel`, `typeLabel`, `clearLabel`, `signLabel`, `redoLabel`, `signedLabel` | | Texts |

Events: `sign({ kind, svg, text, signedAt })` with standalone SVG for a drawn signature or the text for a typed one, and `clear`. Slot: `default`, the small print. Exposed: `clear()`, `sign()`.

`strokes.ts` turns pointer positions into lines whose width follows speed or pen pressure. Typed names use the font Mrs Saint Delafield when the app loads it, otherwise a script font of the system. With reduced motion the trail is left out, signing gives a soft halo and clearing a plain fade.
