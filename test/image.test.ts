import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { readImage } from '../src/pattern'

const heicTo = vi.hoisted(() => vi.fn())
vi.mock('heic-to/csp', () => ({ heicTo }))

const decode = vi.fn()
const drawImage = vi.fn()

beforeEach(() => {
  vi.stubGlobal(
    'Image',
    class {
      width = 600
      height = 900
      decode = decode
    },
  )
  const context = {
    fillRect: vi.fn(),
    drawImage,
    getImageData: () => ({ data: new Uint8ClampedArray() }),
  }
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

it('prefers browser decoding, including for HEIC', async () => {
  await expect(readImage(new File([], 'photo.heic'))).resolves.toMatchObject({
    width: 667,
    height: 1000,
  })
  expect(heicTo).not.toHaveBeenCalled()
})

it.each([
  ['photo.HEIC', ''],
  ['photo.heif', 'application/octet-stream'],
  ['photo', 'image/heic'],
  ['photo', 'image/heif'],
])('samples and releases the fallback bitmap for %s (%s)', async (name, type) => {
  const file = new File([], name, { type })
  decode.mockRejectedValueOnce(new Error('Unsupported image'))
  const bitmap = { width: 4000, height: 3000, close: vi.fn() }
  heicTo.mockResolvedValueOnce(bitmap)

  await expect(readImage(file)).resolves.toMatchObject({ name, width: 1000, height: 750 })
  expect(heicTo).toHaveBeenCalledWith({ blob: file, type: 'bitmap' })
  expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1000, 750)
  expect(bitmap.close).toHaveBeenCalledOnce()
})

it('keeps unrelated decode errors out of the HEIC fallback', async () => {
  decode.mockRejectedValueOnce(new Error('Invalid image'))
  await expect(readImage(new File([], 'broken.jpg'))).rejects.toThrow('Invalid image')
  expect(heicTo).not.toHaveBeenCalled()
})
