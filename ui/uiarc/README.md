# uiarc

Made purely as inspiration: an unofficial Vue remake of components from [Arc](https://uiarc.dev) by Elia Kuratli, on Nuxt UI. The original repository is [kuratlielia/uiarc](https://github.com/kuratlielia/uiarc). Not affiliated with or endorsed by Arc. Free components are ported from that repository (MIT, see [`LICENSE`](./LICENSE)); items with `tier: 'pro'` are written from scratch after the public pages and contain no Arc Pro source.

## Use

Import [`theme.css`](./theme.css) once after Nuxt UI's CSS: it holds Arc's accent, series colours, shadows and easings as `--arc-*`. Surfaces, text and borders follow your Nuxt UI theme. Components with springs also need [`spring.ts`](./spring.ts) and [`ui/motion.ts`](../motion.ts); the Code tab of an item lists every file it uses.
