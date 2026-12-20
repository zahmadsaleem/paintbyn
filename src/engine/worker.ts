import { analyze } from './palette.ts'
import { makeRegions } from './regions.ts'
import { trace } from './trace.ts'
import { pageSize, type Reply, type Request, type Source } from '../pattern.ts'

let source: Source
let image: ReturnType<typeof analyze>
let toneKey = ''
let paletteKey = ''
let colors: string[]
let mapped: Uint8Array

self.onmessage = ({ data }: MessageEvent<Request>) => {
  const { id, paper, brush, palette, adjustments } = data
  try {
    if (data.source) source = data.source
    const { width, height } = source
    const nextTones = JSON.stringify(adjustments)
    if (data.source || toneKey !== nextTones) {
      image = analyze(source.data, adjustments)
      toneKey = nextTones
      paletteKey = ''
    }
    const nextPalette = JSON.stringify(palette)
    if (paletteKey !== nextPalette) {
      colors = typeof palette === 'number' ? image.extract(palette) : palette
      mapped = image.map(colors)
      paletteKey = nextPalette
    }
    const page = pageSize(paper, width > height)
    // Leave a 10 mm print margin on each side, never crop the original.
    const mmPerPixel = Math.min((page.width - 20) / width, (page.height - 20) / height)
    const { map, labels } = makeRegions(mapped, width, height, colors, brush / mmPerPixel)
    const { outline, fills } = trace(map, width, height, colors.length)
    const pattern = { width, height, colors, labels, outline, fills, mmPerPixel, page }
    self.postMessage({ id, pattern } satisfies Reply)
  } catch (error) {
    console.error(error)
    self.postMessage({ id } satisfies Reply)
  }
}
