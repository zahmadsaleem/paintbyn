import { analyze } from './palette.ts'
import { makeRegions } from './regions.ts'
import { trace } from './trace.ts'
import { pageSize, type Reply, type Request } from '../pattern.ts'

let width = 0,
  height = 0
let image: ReturnType<typeof analyze>
let previous = ''
let colors: string[]
let mapped: Uint8Array

self.onmessage = ({ data }: MessageEvent<Request>) => {
  const { id, source, paper, brush, palette } = data
  try {
    if (source) {
      width = source.width
      height = source.height
      image = analyze(source.data)
      previous = ''
    }
    const key = JSON.stringify(palette)
    if (previous !== key) {
      colors = typeof palette === 'number' ? image.extract(palette) : palette
      mapped = image.map(colors)
      previous = key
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
