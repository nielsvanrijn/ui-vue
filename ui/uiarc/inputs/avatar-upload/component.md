# Avatar upload

Own build after the public page and docs of Arc's [Avatar upload](https://uiarc.dev/components/avatar-upload) by Elia Kuratli; it holds none of the Arc Pro source.
Method: sizes, colours and texts of every state of the public preview, the photo's place after each key, drag, scroll and slider step, and frames of opening and saving, against ours; screenshots side by side (dark and light at 1440, dark at 390).

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `name` | `string` | required |
| `onUpload` | `(image, { report, signal, original }) => Promise<string \| void>` | required |
| `src` | `string` | |
| `onRemove` | `() => void` | |
| `accept` | `string[]` | PNG, JPEG, WebP |
| `maxSize` | `number` | `5242880` |
| `size` | `number` | `88` |
| `outputSize` | `number` | `512` |
| `label` | `string` | `'Profile photo'` |
| `hint` | `string` | the types and the size limit |
| `disabled` | `boolean` | `false` |

`@error({ code, message })` fires with every error shown. The slot `hint` takes markup. Through a template ref: `open()` shows the file picker and `selectFile(file)` runs a file through the same checks.

`onUpload` stays a prop because its promise steers the ring; `onRemove` because the Remove button only shows when it is there. The component sends nothing itself.

## Keyboard

- Avatar: Enter or Space opens the file picker.
- Crop area: the arrows move the photo by 2% of the circle, with Shift by 10%; plus and minus zoom, 0 resets, Enter saves, Escape cancels.

## Differences from the original

- **React → Vue:** `onError` is an emit, `ref` is `defineExpose`, `hint` is a prop and a slot, `className` and `style` are Vue's own.
- **Ring:** it follows the reported progress on a spring. In Arc's preview the ring runs behind the percentage beside it.
- **Announcements:** one live region speaks the state and steps of 25%; the percentage on screen is not one, so it is not read out at every change.
- **Stored photo:** a URL from `onUpload` is loaded first and then takes over, so the avatar never flashes empty. A `src` that does not load shows the initials.
- **Colours:** surfaces and grey text follow Nuxt UI's tokens; icons are Lucide's.
- **Demo:** our own people. The upload is simulated and nothing leaves the browser.

## Limits

- The crop is always a circle in a square, without rotation.
- What the browser cannot decode (HEIC outside Safari, for example) gives the "couldn't be opened" message, also when `accept` allows it.
- The progress is as honest as the values given to `report`.
