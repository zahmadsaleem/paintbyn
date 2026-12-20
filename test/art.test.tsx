import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vite-plus/test'
import { PrintPages, Studio } from '../src/Art'
import { neutralTones, type Pattern } from '../src/pattern'

const source = { name: 'Sample', width: 50, height: 50, data: new Uint8ClampedArray(50 * 50 * 4) }

const pattern: Pattern = {
  width: 50,
  height: 50,
  page: { width: 210, height: 297 },
  mmPerPixel: 1,
  colors: ['#123456', '#abcdef'],
  fills: ['M0 0L50 0L0 50Z', 'M50 0L50 50L0 50Z'],
  outline: 'M50 0L0 50',
  labels: [
    { x: 15, y: 15, radius: 14, color: 0 },
    { x: 35, y: 35, radius: 14, color: 1 },
  ],
}

it('shows the sampled source on its own in Original without changing the printed pages', () => {
  const props = {
    pattern,
    source,
    numbers: true,
    lines: true,
    adjustments: { ...neutralTones, brightness: 25 },
  }
  const original = renderToStaticMarkup(<Studio {...props} mode="Original" />)
  const print = renderToStaticMarkup(<PrintPages {...props} />)
  expect(original).toContain('<canvas width="50" height="50"')
  expect(original).not.toContain(pattern.outline)
  expect(original).not.toContain('Compare color and outline')
  expect(print).not.toContain('<canvas')
  expect(print).toContain(pattern.outline)
})

it.each([true, false])('applies Show lines (%s) only to the painted image', (lines) => {
  const props = { pattern, source, adjustments: neutralTones, numbers: true, lines }
  const color = renderToStaticMarkup(<Studio {...props} mode="Color" />)
  const worksheet = renderToStaticMarkup(<Studio {...props} mode="Outline" />)
  const split = renderToStaticMarkup(<Studio {...props} mode="Split" />)
  const print = renderToStaticMarkup(<PrintPages {...props} />)

  expect(color.includes(pattern.outline)).toBe(lines)
  for (const fill of pattern.fills) expect(color).toContain(fill)
  expect(worksheet).toContain(pattern.outline)
  expect(worksheet).toContain('<text')
  for (const view of [split, print]) {
    expect(view).toContain(color.match(/<svg class="painting".*?<\/svg>/)![0])
    expect(view).toContain(worksheet.match(/<svg class="outline".*?<\/svg>/)![0])
  }
})
