type Point = { x: number; y: number }

// Simplify an edge between junctions. Fixed endpoints let independent curves
// meet cleanly even where three or four paints share a corner.
function simplify(raw: Point[]) {
  // Average out the pixel stair steps before fitting curves.
  const points = raw.map((p, i) => {
    if (i < 2 || i >= raw.length - 2) return p
    return {
      x: (raw[i - 2].x + raw[i - 1].x + p.x + raw[i + 1].x + raw[i + 2].x) / 5,
      y: (raw[i - 2].y + raw[i - 1].y + p.y + raw[i + 1].y + raw[i + 2].y) / 5,
    }
  })
  const result = [points[0]]
  function segment(first: number, last: number) {
    const a = points[first],
      b = points[last]
    const dx = b.x - a.x,
      dy = b.y - a.y
    const length2 = dx * dx + dy * dy
    let index = -1,
      max = 0.75 ** 2
    for (let i = first + 1; i < last; i++) {
      const x = points[i].x - a.x,
        y = points[i].y - a.y
      const t = length2 ? Math.max(0, Math.min(1, (x * dx + y * dy) / length2)) : 0
      const d = (x - dx * t) ** 2 + (y - dy * t) ** 2
      if (d > max) {
        max = d
        index = i
      }
    }
    if (index >= 0) {
      segment(first, index)
      segment(index, last)
    } else {
      result.push(b)
    }
  }
  segment(0, points.length - 1)
  return result
}

function curve(points: Point[]) {
  const last = points.length - 1
  let path = ''
  // Round the corners of the simplified polyline, limiting the rounding
  // distance on long straight runs to keep sharp features recognizable.
  for (let i = 1; i < last; i++) {
    const p = points[i]
    function toward(q: Point) {
      const dx = q.x - p.x,
        dy = q.y - p.y
      const k = Math.min(0.5, 6 / Math.hypot(dx, dy))
      return Math.round((p.x + dx * k) * 10) / 10 + ' ' + Math.round((p.y + dy * k) * 10) / 10
    }
    path += 'L' + toward(points[i - 1]) + 'Q' + p.x + ' ' + p.y + ' ' + toward(points[i + 1])
  }
  return path + 'L' + points[last].x + ' ' + points[last].y
}

interface Edge {
  start: number
  end: number
  path: string
  used?: boolean
}

export function trace(map: Uint8Array, w: number, h: number, count: number) {
  const stride = w + 1
  const links = new Uint8Array(stride * (h + 1))
  const step = [1, stride, -1, -stride]
  const outside = -1
  function pixel(x: number, y: number) {
    return x < 0 || y < 0 || x >= w || y >= h ? outside : map[x + y * w]
  }
  // Bits denote outgoing edges in clockwise order from east.
  for (let y = 0; y <= h; y++) {
    for (let x = 0; x <= w; x++) {
      const p = x + y * stride
      const paint = pixel(x, y)
      if (x < w && paint !== pixel(x, y - 1)) {
        links[p] |= 1
        links[p + 1] |= 4
      }
      if (y < h && paint !== pixel(x - 1, y)) {
        links[p] |= 2
        links[p + stride] |= 8
      }
    }
  }
  const junction = Uint8Array.from(links, (mask) =>
    Number(mask !== 0 && ![3, 5, 6, 9, 10, 12].includes(mask)),
  )
  junction[0] = junction[w] = junction[h * stride] = junction[h * stride + w] = 1

  const byPaint = Array.from({ length: count }, () => new Map<number, Edge[]>())
  let outline = ''
  const move = (p: number) => 'M' + (p % stride) + ' ' + Math.floor(p / stride)
  function add(color: number, edge: Edge) {
    if (color === outside) return
    const edges = byPaint[color].get(edge.start) ?? []
    edges.push(edge)
    byPaint[color].set(edge.start, edges)
  }

  function walk(start: number) {
    const x = start % stride,
      y = Math.floor(start / stride)
    const neighbors = [pixel(x, y), pixel(x - 1, y), pixel(x - 1, y - 1), pixel(x, y - 1)]
    const dir = 31 - Math.clz32(links[start])
    const right = neighbors[dir],
      left = neighbors[(dir + 3) % 4]
    const points = [{ x, y }]
    let p = start
    do {
      const d = 31 - Math.clz32(links[p])
      links[p] ^= 1 << d
      p += step[d]
      links[p] ^= 1 << ((d + 2) % 4)
      points.push({ x: p % stride, y: Math.floor(p / stride) })
    } while (p !== start && !junction[p])

    const simple = simplify(points)
    const path = curve(simple)
    if (right !== outside && left !== outside) outline += move(start) + path
    add(right, { start, end: p, path })
    add(left, { start: p, end: start, path: curve(simple.reverse()) })
  }

  for (let i = 0; i < links.length; i++) {
    if (junction[i]) while (links[i]) walk(i)
  }
  // Closed islands have no junctions.
  for (let i = 0; i < links.length; i++) if (links[i]) walk(i)

  const fills = byPaint.map((graph) => {
    let path = ''
    for (const edges of graph.values()) {
      for (const edge of edges) {
        if (edge.used) continue
        path += move(edge.start)
        let e = edge
        do {
          path += e.path
          e.used = true
          if (e.end === edge.start) break
          e = graph.get(e.end)!.find((next) => !next.used)!
        } while (e)
        path += 'Z'
      }
    }
    return path
  })
  return { outline, fills }
}
