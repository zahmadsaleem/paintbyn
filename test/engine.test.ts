import { describe, expect, it } from 'vite-plus/test'
import { analyze } from '../src/engine/palette.ts'
import { makeRegions } from '../src/engine/regions.ts'
import { trace } from '../src/engine/trace.ts'
import { imageBlob, neutralTones, pageSize } from '../src/pattern.ts'

const paints = ['#FDFDFD', '#111111', '#FF0000']

function raster(width: number, height: number, pixel: (x: number, y: number) => number) {
  return Uint8Array.from({ length: width * height }, (_, p) => pixel(p % width, Math.floor(p / width)))
}

describe('image uploads', () => {
  it.each(['', 'application/octet-stream'])(
    'identifies WebP with MIME type "%s" without changing the bytes',
    async (type) => {
      const file = new File([Uint8Array.of(0, 127, 255)], 'photo.WEBP', { type })
      const blob = imageBlob(file)
      expect(blob.type).toBe('image/webp')
      expect(await blob.arrayBuffer()).toEqual(await file.arrayBuffer())
    },
  )

  it('keeps recognized images and other untyped files intact', () => {
    const webp = new File([], 'photo.webp', { type: 'image/webp' })
    const png = new File([], 'photo.png')
    expect(imageBlob(webp)).toBe(webp)
    expect(imageBlob(png)).toBe(png)
  })
})

describe('paint selection', () => {
  const image = analyze(new Uint8ClampedArray([254, 10, 0, 255, 12, 13, 11, 255, 255, 255, 255, 255]))

  it('matches to the supplied set without renumbering paints', () => {
    expect(image.map(paints)).toEqual(Uint8Array.of(2, 1, 0))
    expect(image.map(paints.toReversed())).toEqual(Uint8Array.of(0, 1, 2))
  })

  it('keeps the palette deterministic and does not invent additional colors', () => {
    expect(image.extract(2)).toHaveLength(2)
    expect(image.extract(16)).toEqual(image.extract(3))
    expect(image.extract(16).sort()).toEqual(['#0C0D0B', '#FE0A00', '#FFFFFF'])
  })
})

describe('image adjustments', () => {
  it('adjusts the source before extracting paints and restores the original exactly', () => {
    const data = Uint8ClampedArray.of(64, 128, 192, 255)
    const sample = (changes: Partial<typeof neutralTones>) =>
      analyze(data, { ...neutralTones, ...changes }).extract(1)[0]
    expect(sample({ black: 64, white: 192 })).toBe('#0080FF')
    expect(sample({ midtones: -100 })).toBe('#104091')
    expect(sample({ brightness: 20 })).toBe('#73B3F3')
    expect(sample({ contrast: -100 })).toBe('#808080')
    expect(sample({})).toBe('#4080C0')
    expect(data).toEqual(Uint8ClampedArray.of(64, 128, 192, 255))
  })

  it('remaps to a fixed palette without changing the paints', () => {
    const data = Uint8ClampedArray.of(50, 50, 50, 255)
    const colors = ['#FFFFFF', '#000000']
    expect(analyze(data).map(colors)[0]).toBe(1)
    expect(analyze(data, { ...neutralTones, brightness: 60 }).map(colors)[0]).toBe(0)
    expect(colors).toEqual(['#FFFFFF', '#000000'])
  })
})

describe('brush clearance and numbers', () => {
  it('centers the only number on a uniform sheet', () => {
    const { labels } = makeRegions(new Uint8Array(51 * 31), 51, 31, paints, 8)
    expect(labels).toHaveLength(1)
    expect(labels[0]).toMatchObject({ x: 25.5, y: 15.5, radius: 15.5, color: 0 })
  })

  it('keeps a small island only when it fits the brush', () => {
    const input = raster(90, 90, (x, y) => (Math.hypot(x - 45, y - 45) < 7 ? 2 : 0))
    const fine = makeRegions(input, 90, 90, paints, 6)
    const broad = makeRegions(input, 90, 90, paints, 20)
    expect(fine.labels.map((l) => l.color)).toEqual([0, 2])
    expect(broad.labels.map((l) => l.color)).toEqual([0])
    expect(broad.map.every((value) => value === 0)).toBe(true)
  })

  it('checks width even if a strip covers many pixels', () => {
    const input = raster(200, 80, (_, y) => (y >= 38 && y < 43 ? 1 : 0))
    expect(makeRegions(input, 200, 80, paints, 3).labels).toHaveLength(3)
    expect(makeRegions(input, 200, 80, paints, 9).labels).toHaveLength(1)
  })

  it('places a number inside each separate patch of a repeated paint', () => {
    const w = 127
    const input = raster(w, 100, (x, y) => {
      if (y < 18) return 2
      if (Math.abs(x - 63) < 16) return 1
      return (x * y) % 17 === 5 ? 2 : 0
    })
    const { map, labels } = makeRegions(input, w, 100, paints, 10)
    expect(labels.map((l) => l.color)).toEqual([2, 0, 1, 0])
    for (const { x, y, radius, color } of labels) {
      expect(radius).toBeGreaterThanOrEqual(5)
      expect(map[Math.floor(y) * w + Math.floor(x)]).toBe(color)
    }
  })
})

describe('print geometry', () => {
  it('orients the selected paper to the source', () => {
    expect(pageSize('A4', true)).toEqual({ width: 297, height: 210 })
    expect(pageSize('US Letter', false)).toEqual({ width: 215.9, height: 279.4 })
  })

  it('draws each shared boundary once and closes fill paths around holes', () => {
    const map = raster(50, 40, (x, y) => (x > 30 ? 2 : x >= 5 && x < 15 && y >= 5 && y < 15 ? 1 : 0))
    const { outline, fills } = trace(map, 50, 40, 3)
    expect(outline.match(/M/g)).toHaveLength(2)
    expect(fills.map((path) => path.match(/Z/g)?.length)).toEqual([2, 1, 1])
    expect(outline).not.toMatch(/NaN|Infinity/)
  })
})
