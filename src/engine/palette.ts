import { neutralTones, type Adjustments } from '../pattern.ts'

// Squared Euclidean distance in OKLab gives the same metric for choosing
// paints and matching pixels, including in dark or desaturated images.
type Lab = [number, number, number]

const linear = Float64Array.from({ length: 256 }, (_, i) => {
  const n = i / 255
  return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4
})

function lab(r: number, g: number, b: number): Lab {
  r = linear[r]
  g = linear[g]
  b = linear[b]
  const l = Math.cbrt(0.41222147 * r + 0.53633254 * g + 0.05144599 * b)
  const m = Math.cbrt(0.2119035 * r + 0.68069955 * g + 0.10739696 * b)
  const s = Math.cbrt(0.08830246 * r + 0.28171884 * g + 0.6299787 * b)
  return [
    0.21045426 * l + 0.79361779 * m - 0.00407205 * s,
    1.9779985 * l - 2.42859221 * m + 0.45059371 * s,
    0.02590404 * l + 0.78277177 * m - 0.80867577 * s,
  ]
}

function distance(a: Lab, b: Lab) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
}

export function paintLab(hex: string) {
  const value = parseInt(hex.slice(1), 16)
  return lab(value >> 16, (value >> 8) & 255, value & 255)
}

export function difference(a: string, b: string) {
  return Math.sqrt(distance(paintLab(a), paintLab(b)))
}

// Keep related paints together, light to dark within each hue family.
function order(color: string) {
  const [lightness, a, b] = paintLab(color)
  if (Math.hypot(a, b) < 0.035) return lightness > 0.7 ? -lightness : 6 - lightness
  const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
  const family = hue < 110 ? 1 : hue < 175 ? 2 : hue < 215 ? 3 : hue < 285 ? 4 : 5
  return family - lightness
}

function closest(point: Lab, colors: Lab[]) {
  let best = 0
  let score = Infinity
  for (let i = 0; i < colors.length; i++) {
    const d = distance(point, colors[i])
    if (d < score) {
      best = i
      score = d
    }
  }
  return best
}

function hex(rgb: number[]) {
  return (
    '#' +
    rgb
      .map((c) => Math.round(c).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  )
}

// The original preview and the worker use the same lookup before sampling.
export function toneCurve({ black, white, midtones, brightness, contrast }: Adjustments) {
  const gamma = 2 ** (-midtones / 100)
  const slope = (100 + contrast) / (100 - Math.max(0, contrast) * 0.9)
  return Uint8ClampedArray.from({ length: 256 }, (_, i) => {
    const level = Math.max(0, Math.min(1, (i - black) / (white - black)))
    return 255 * ((level ** gamma - 0.5) * slope + 0.5 + brightness / 100)
  })
}

export function analyze(data: Uint8ClampedArray, adjustments = neutralTones) {
  const curve = toneCurve(adjustments)
  // Each 5-bit RGB bin stores its true mean, so a solid input color is exact.
  const keys = new Uint16Array(data.length / 4)
  const bins = new Map<number, number[]>()
  for (let i = 0; i < keys.length; i++) {
    const r = curve[data[i * 4]],
      g = curve[data[i * 4 + 1]],
      b = curve[data[i * 4 + 2]]
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
    keys[i] = key
    const bin = bins.get(key)
    if (bin) {
      bin[0] += r
      bin[1] += g
      bin[2] += b
      bin[3]++
    } else {
      bins.set(key, [r, g, b, 1])
    }
  }
  const samples = Array.from(bins, ([key, [r, g, b, n]]) => {
    const rgb = [r / n, g / n, b / n]
    const point = lab(Math.round(rgb[0]), Math.round(rgb[1]), Math.round(rgb[2]))
    return { key, rgb, point, weight: n ** 0.8 }
  })

  function extract(count: number) {
    // Weighted farthest-first seeding keeps small accents in the palette.
    const centers: Lab[] = []
    const distances = new Float64Array(samples.length).fill(1)
    while (centers.length < count) {
      let next = 0,
        highest = 0
      for (let i = 0; i < samples.length; i++) {
        const { point, weight } = samples[i]
        if (centers.length) {
          distances[i] = Math.min(distances[i], distance(point, centers[centers.length - 1]))
        }
        const score = distances[i] * Math.sqrt(weight)
        if (score > highest) {
          next = i
          highest = score
        }
      }
      if (highest === 0) break
      centers.push(samples[next].point)
    }

    let palette: string[] = []
    for (let pass = 0; pass < 18; pass++) {
      const groups = centers.map(() => ({ sum: [0, 0, 0], rgb: [0, 0, 0], total: 0 }))
      for (const { point, rgb, weight } of samples) {
        const group = groups[closest(point, centers)]
        for (let i = 0; i < 3; i++) {
          group.sum[i] += weight * point[i]
          group.rgb[i] += weight * rgb[i]
        }
        group.total += weight
      }
      let change = 0
      palette = groups.map(({ sum, rgb, total }, i) => {
        if (total === 0) return palette[i]
        const center = sum.map((v) => v / total) as Lab
        change += distance(centers[i], center)
        centers[i] = center
        return hex(rgb.map((v) => v / total))
      })
      if (change < 1e-8) break
    }
    return [...new Set(palette)].sort((a, b) => order(a) - order(b))
  }

  function map(palette: string[]) {
    const paints = palette.map(paintLab)
    const lookup = new Uint8Array(1 << 15)
    for (const { key, point } of samples) lookup[key] = closest(point, paints)
    return Uint8Array.from(keys, (key) => lookup[key])
  }

  return { extract, map }
}
