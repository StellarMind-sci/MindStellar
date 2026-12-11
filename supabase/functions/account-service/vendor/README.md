Vendored decoder: `@stacksjs/ts-webp@0.1.7`, `dist/index.js`, unchanged as `ts-webp.mjs`.

Source: https://github.com/stacksjs/ts-webp

Registry archive SHA-512:
`MKIO37g9Y1kIOCeAkrctT2yM5wFwKCL6IY+K7QeLifIq504S1n2bK20OR/AsUecQwmSuK4eXECXhcb7as8m5LA==`

MIT license, author Chris Breuer. Pure JavaScript decoding has no runtime dependencies, filesystem or native-library requirements. Only synchronous `decode` is used. `encodeAsync` and its optional CLI backend are never used.

The considered @jsquash/webp 1.5.0 decoder reported libwebp 1.1.0 at runtime, so was not retained. The service caps bytes and independently checks the complete container and dimensions before decoding. CPU/runtime limits remain enforced by Edge; a corpus test is recommended before future decoder upgrades.
