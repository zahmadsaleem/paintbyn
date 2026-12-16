# Paintbyn

A browser-based paint-by-number editor. Uploaded images stay in the browser. No backend or API keys are needed.

## Run locally

Use Node.js 24 and pnpm. The project uses React, TypeScript and Vite+.

```sh
pnpm install
pnpm dev
```

Run `pnpm test` for the image-processing tests, `pnpm check` for formatting and lint checks, and `pnpm build` to check types and build the static site in `dist/`. Use `pnpm preview` to preview the build.

## Publish

The [live app](https://madsolame.com/paintbyn/) is served by the existing GitHub Pages site. The source repository is private. To update the public site, run `pnpm build` and publish only the contents of `dist/` in the `paintbyn/` folder on the `master` branch of `zahmadsaleem/zahmadsaleem.github.io`. Its Pages workflow deploys that branch. Pushing here alone does not update the site.

## Make a sheet

1. Upload or drop an image. The [alpine lake illustration](docs/sample-art.md) is a working example.
2. Choose a palette. **From image** samples up to the selected number of colors. Under **Edit**, adjust individual paints or choose **Paste colors** and enter 2–32 six-digit hex values, such as `#1B3563, #E96533, #FCF5DC`. Custom colors keep their order across image uploads in the current session.
3. Choose paper and a brush diameter. Larger brushes merge more details. Drag the divider to compare the two views. Zoom in and drag to pan.
4. **Print** opens the browser print dialog. Use the selected paper size and 100% scale to preserve the brush measurements. Page one is the worksheet. Page two has the color reference and numbered key. Choose only page one to save ink, or select the browser's PDF destination to save the set.

## How it works

The browser samples the image at 1,000 pixels along its long edge and composites transparency over white. A Web Worker extracts an automatic palette using weighted clustering in OKLab or uses the supplied paints. It assigns pixels by perceptual distance, smooths the map and finds connected regions.

The brush setting targets the diameter of a circle that fits inside each region, accounting for the selected paper and 10 mm print margins. Narrow tips can still require a finer brush. The worker merges small regions into neighbors and positions numbers at points with the most clearance. Shared edges become SVG paths for both the color reference and the printable outlines.
