import { difference } from './palette.ts'

export interface Label {
  x: number
  y: number
  radius: number
  color: number
}

// Rolling square majority filter. This removes narrow streaks without
// introducing intermediate paints along high-contrast edges.
function smooth(input: Uint8Array, w: number, h: number, count: number, r: number) {
  const output = new Uint8Array(input.length)
  const columns = new Int32Array(w * count)
  const totals = new Int32Array(count)

  function row(y: number, amount: number) {
    if (y < 0 || y >= h) return
    for (let x = 0; x < w; x++) columns[x * count + input[y * w + x]] += amount
  }

  for (let y = 0; y < r; y++) row(y, 1)
  for (let y = 0; y < h; y++) {
    row(y + r, 1)
    row(y - r - 1, -1)
    totals.fill(0)
    for (let x = -r; x < w; x++) {
      const left = (x - r - 1) * count,
        right = (x + r) * count
      let best = x < 0 ? 0 : input[y * w + x]
      for (let i = 0; i < count; i++) {
        if (right < columns.length) totals[i] += columns[right + i]
        if (left >= 0) totals[i] -= columns[left + i]
      }
      if (x >= 0) {
        for (let i = 0; i < count; i++) if (totals[i] > totals[best]) best = i
        output[y * w + x] = best
      }
    }
  }
  return output
}

// Approximate the distance to the nearest border with two chamfer passes.
// A pixel on the edge of its region has half a pixel of clearance.
function clearance(map: Uint8Array, w: number) {
  const d = new Float32Array(map.length)
  const diagonal = Math.SQRT2
  for (let i = 0; i < map.length; i++) {
    const color = map[i]
    if (
      i < w ||
      i >= map.length - w ||
      i % w === 0 ||
      i % w === w - 1 ||
      map[i - 1] !== color ||
      map[i + 1] !== color ||
      map[i - w] !== color ||
      map[i + w] !== color
    ) {
      d[i] = 0.5
    } else {
      d[i] = Math.min(d[i - 1] + 1, d[i - w] + 1, d[i - w - 1] + diagonal, d[i - w + 1] + diagonal)
    }
  }
  for (let i = map.length - w - 2; i > w; i--) {
    d[i] = Math.min(d[i], d[i + 1] + 1, d[i + w] + 1, d[i + w - 1] + diagonal, d[i + w + 1] + diagonal)
  }
  return d
}

// Four-connected flood fill. Keep each region's pixels contiguous in one
// buffer so even a noisy photograph doesn't allocate an array per island.
function components(map: Uint8Array, w: number) {
  const d = clearance(map, w)
  const seen = new Uint8Array(map.length)
  const pixels = new Int32Array(map.length)
  const regions = []
  let end = 0
  function visit(i: number, color: number) {
    if (seen[i] || map[i] !== color) return
    seen[i] = 1
    pixels[end++] = i
  }

  for (let i = 0; i < map.length; i++) {
    if (seen[i]) continue
    const color = map[i]
    const start = end
    let cx = 0,
      cy = 0,
      radius = 0
    visit(i, color)
    for (let n = start; n < end; n++) {
      const p = pixels[n],
        x = p % w
      cx += x
      cy += Math.floor(p / w)
      radius = Math.max(radius, d[p])
      if (x) visit(p - 1, color)
      if (x < w - 1) visit(p + 1, color)
      visit(p - w, color)
      visit(p + w, color)
    }
    cx /= end - start
    cy /= end - start
    let x = 0,
      y = 0,
      best = Infinity
    for (let n = start; n < end; n++) {
      const p = pixels[n]
      if (d[p] !== radius) continue
      const px = p % w,
        py = Math.floor(p / w)
      const dist = (px - cx) ** 2 + (py - cy) ** 2
      if (dist < best) {
        x = px + 0.5
        y = py + 0.5
        best = dist
      }
    }
    regions.push({ x, y, radius, color, start, end })
  }
  return { pixels, regions }
}

export function makeRegions(
  input: Uint8Array,
  w: number,
  h: number,
  colors: string[],
  diameter: number,
) {
  const map = smooth(input, w, h, colors.length, Math.max(1, Math.round(diameter * 0.19)))
  const { pixels, regions } = components(map, w)
  const threshold = diameter / 2
  let pending = regions.filter((region) => region.radius < threshold)
  if (!pending.length) return { map, labels: regions }

  // Every repaint must touch a region that already accommodates the brush.
  // This preserves that region's core even when several tiny islands meet.
  if (pending.length === regions.length) {
    const largest = regions.reduce((a, b) => (a.radius >= b.radius ? a : b))
    pending = pending.filter((region) => region !== largest)
  }
  const unknown = 255
  for (const { start, end } of pending) {
    for (let i = start; i < end; i++) map[pixels[i]] = unknown
  }
  const weights = colors.map((a) => colors.map((b) => 1 / (0.08 + difference(a, b)) ** 2))
  const contacts = new Int32Array(colors.length)
  function add(p: number) {
    if (map[p] < colors.length) contacts[map[p]]++
  }
  while (pending.length) {
    pending = pending.filter(({ start, end, color }) => {
      contacts.fill(0)
      for (let i = start; i < end; i++) {
        const p = pixels[i]
        if (p % w) add(p - 1)
        if (p % w < w - 1) add(p + 1)
        add(p - w)
        add(p + w)
      }
      let best = -1,
        score = 0
      for (let c = 0; c < colors.length; c++) {
        const value = contacts[c] * weights[color][c]
        if (value > score) {
          best = c
          score = value
        }
      }
      if (best < 0) return true
      for (let i = start; i < end; i++) map[pixels[i]] = best
      return false
    })
  }
  return { map, labels: components(map, w).regions }
}
