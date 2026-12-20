import type { Label } from './engine/regions.ts'

export const papers = {
  A4: [210, 297],
  A3: [297, 420],
  'US Letter': [215.9, 279.4],
  'US Legal': [215.9, 355.6],
} as const

export type Paper = keyof typeof papers

export const neutralTones = { black: 0, white: 255, midtones: 0, brightness: 0, contrast: 0 }
export type Adjustments = typeof neutralTones

export type Size = { width: number; height: number }
export type Source = Size & { data: Uint8ClampedArray; name: string }
export type Pattern = Size & {
  colors: string[]
  labels: Label[]
  outline: string
  fills: string[]
  mmPerPixel: number
  page: Size
}

export interface Options {
  adjustments: Adjustments
  paper: Paper
  brush: number
  palette: number | string[]
}

export interface Request extends Options {
  id: number
  source?: Source
}

export interface Reply {
  id: number
  pattern?: Pattern
}

export function pageSize(paper: Paper, landscape: boolean) {
  const [short, long] = papers[paper]
  return landscape ? { width: long, height: short } : { width: short, height: long }
}

function isHeic(file: File) {
  return /\.(heic|heif)$/i.test(file.name) || /^image\/(heic|heif)(-sequence)?$/i.test(file.type)
}

async function decodeImage(file?: File) {
  const image = new Image()
  const url = file ? URL.createObjectURL(file) : './alpine-lake.png'
  try {
    image.src = url
    await image.decode()
    return image
  } catch (error) {
    if (!file || !isHeic(file)) throw error
    // Only load the decoder when the browser can't open the HEIC itself.
    const { heicTo } = await import('heic-to/csp')
    return heicTo({ blob: file, type: 'bitmap' })
  } finally {
    if (file) URL.revokeObjectURL(url)
  }
}

export async function readImage(file?: File): Promise<Source> {
  const image = await decodeImage(file)
  try {
    return sampleImage(image, file?.name ?? 'Alpine lake')
  } finally {
    if ('close' in image) image.close()
  }
}

function sampleImage(image: HTMLImageElement | ImageBitmap, name: string): Source {
  const ratio = image.width / image.height
  if (!Number.isFinite(ratio) || ratio > 20 || ratio < 0.05) {
    throw new Error('Choose an image with an aspect ratio of 20:1 or less.')
  }
  const canvas = document.createElement('canvas')
  const width = (canvas.width = Math.round(1000 * Math.min(1, ratio)))
  const height = (canvas.height = Math.round(1000 * Math.min(1, 1 / ratio)))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, width, height)
  return { name, width, height, data: ctx.getImageData(0, 0, width, height).data }
}
