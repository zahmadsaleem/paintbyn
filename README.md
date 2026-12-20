# Paintbyn

A browser-based paint-by-number editor. Uploaded images stay in the browser. No backend or API keys are needed.

![Paintbyn in Split view showing a painted alpine lake on the left, its numbered outline on the right, and the 16-color palette](docs/paintbyn.png)

## Run locally

Use Node.js 24 and pnpm. The project uses React, TypeScript and Vite+.

```sh
pnpm install
pnpm dev
```

Run `pnpm test` for the image-processing tests, `pnpm check` for formatting and lint checks, and `pnpm build` to check types and build the static site in `dist/`. Use `pnpm preview` to preview the build.

## Make a sheet

1. Upload or drop a PNG, JPEG, WebP, HEIC, or HEIF image. Paintbyn loads a local HEIC decoder only if your browser needs it. The [alpine lake illustration](docs/sample-art.md) is a working example.
2. Open **Adjust image** to see brightness, contrast and levels update live in **Original**. Switch to **Color**, **Split** or **Outline** to check the pattern while adjusting. Closing the controls from **Original** returns to your previous view. **Reset image** or a new upload restores neutral settings.
3. Choose a palette. **From image** samples up to the selected number of colors. Under **Edit**, adjust individual paints or choose **Paste colors** and enter 2–32 six-digit hex values, such as `#1B3563, #E96533, #FCF5DC`. Custom colors keep their order across image uploads in the current session.
4. Choose paper and a brush diameter. Larger brushes merge more details. Drag the divider to compare the two views. Zoom in and drag to pan.
5. **Show lines** controls the boundaries on the painted preview and printed color reference. **Show numbers** controls the worksheet labels. The worksheet outlines always stay visible.
6. **Print** opens the browser print dialog. Use the selected paper size and 100% scale to preserve the brush measurements. Page one is the worksheet. Page two has the color reference and numbered key. Choose only page one to save ink, or select the browser's PDF destination to save the set.

## How it works

The browser samples the image at 1,000 pixels along its long edge and composites transparency over white. A Web Worker applies tone adjustments to the original samples, extracts an automatic palette using weighted clustering in OKLab or uses the supplied paints, then assigns pixels by perceptual distance.

The brush setting targets the diameter of a circle that fits inside each region, accounting for the selected paper and 10 mm print margins. Narrow tips can still require a finer brush. The worker smooths the map, merges small connected regions into neighbors and positions numbers at points with the most clearance. Shared edges become SVG paths for both the color reference and the printable outlines.
