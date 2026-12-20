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

export function imageBlob(file: File): Blob {
  // Some file pickers and drag sources don't identify WebP by MIME type.
  if ((!file.type || file.type === 'application/octet-stream') && /\.webp$/i.test(file.name)) {
    return file.slice(0, file.size, 'image/webp')
  }
  return file
}

export async function readImage(url: string, name: string): Promise<Source> {
  const image = new Image()
  image.src = url
  await image.decode()
  const ratio = image.naturalWidth / image.naturalHeight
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
