# bundle buddy

[![CI](https://github.com/samccone/bundle-buddy/actions/workflows/ci.yml/badge.svg?branch=bundle-explorer)](https://github.com/samccone/bundle-buddy/actions/workflows/ci.yml)

see what code is in your web bundle, how it got there, and what is duplicated across chunks. 100% client-side, live at https://bundle-buddy.com.

works with **vite**, **rolldown (oxc)**, **rspack**, **bun**, **esbuild**, **turbopack (next.js)**, **webpack**, **rollup**, **parcel**, or **sourcemaps only** (drop `.map` files from any bundler, or import a saved analysis).

### features

- **Overview**: total size, **By Bundle** stacked overlap breakdown, **By File Type**, and **By Directory**.
- **Health Checks**: duplicate `node_modules` detection and **Cross-Bundle Overlap** with an interactive bipartite bundle-overlap network and wasted-bytes table.
- **Analyze**: zoomable treemap, searchable & chunk-filterable module table, **Dependency Ripple** chart, **"Why Is This Here?"** shortest import chains, and a line-by-line **Source Coverage** viewer.

### local dev

```sh
pnpm install
pnpm dev
```

open `/dev` while running locally to preview views with fixture data. `pnpm run preflight` runs typecheck, vitest (including real esbuild, Rollup, Vite/Rolldown, and Rspack integration tests), and build.

deploys automatically to github pages on push to `bundle-explorer`.

---

The design document for the project is here:
https://docs.google.com/document/d/1ycGVBJmwIVs34yhC0oTqv_WH5f0fs2SAFmzyTiBK99k/edit

The TODO list for the project is here:
https://docs.google.com/document/d/1lStU7UmfwqgSmyhAgM7jtpQNcoI2czmPeLuC0-gNn7g/edit

The legacy version of bundle-buddy (still installable via npm) can be viewed here:
https://github.com/samccone/bundle-buddy/tree/5b79c7645677e78d29f0201aad582a346b88122a
