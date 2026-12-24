# bundle buddy

[![CI](https://github.com/samccone/bundle-buddy/actions/workflows/ci.yml/badge.svg?branch=bundle-explorer)](https://github.com/samccone/bundle-buddy/actions/workflows/ci.yml)

see what code is in your web bundle, and how it got there. 100% client-side, live at https://bundle-buddy.com.

works with webpack, rspack, rollup, parcel, and esbuild (drop in your stats/graph json and sourcemaps, or import a saved analysis).

### local dev

```sh
pnpm install
pnpm dev
```

open `/dev` while running locally to preview views with fixture data. `pnpm run preflight` runs typecheck, vitest, and build.

deploys automatically to github pages on push to `bundle-explorer`.

---

The design document for the project is here:
https://docs.google.com/document/d/1ycGVBJmwIVs34yhC0oTqv_WH5f0fs2SAFmzyTiBK99k/edit

The TODO list for the project is here:
https://docs.google.com/document/d/1lStU7UmfwqgSmyhAgM7jtpQNcoI2czmPeLuC0-gNn7g/edit

The legacy version of bundle-buddy (still installable via npm) can be viewed here:
https://github.com/samccone/bundle-buddy/tree/5b79c7645677e78d29f0201aad582a346b88122a
