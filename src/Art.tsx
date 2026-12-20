import { memo, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, Maximize, Minus, Plus } from 'lucide-react'
import { toneCurve } from './engine/palette'
import type { Adjustments, Pattern, Source } from './pattern'

export type Mode = 'Original' | 'Color' | 'Split' | 'Outline'

interface ImageProps {
  source: Source
  adjustments: Adjustments
}

function Original({ source, adjustments }: ImageProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<ImageData | null>(null)
  const { width, height, data } = source

  // Draw directly from the unmodified source while the worker regenerates
  // the worksheet. Reuse the output buffer throughout a slider drag.
  useLayoutEffect(() => {
    const ctx = canvas.current!.getContext('2d')!
    if (frame.current?.width !== width || frame.current.height !== height) {
      frame.current = ctx.createImageData(width, height)
    }
    const pixels = frame.current.data
    const curve = toneCurve(adjustments)
    for (let i = 0; i < data.length; i += 4) {
      pixels[i] = curve[data[i]]
      pixels[i + 1] = curve[data[i + 1]]
      pixels[i + 2] = curve[data[i + 2]]
      pixels[i + 3] = data[i + 3]
    }
    ctx.putImageData(frame.current, 0, 0)
  }, [width, height, data, adjustments])

  return (
    <canvas
      ref={canvas}
      width={width}
      height={height}
      role="img"
      aria-label="Original image with adjustments"
    />
  )
}

interface ArtProps {
  pattern: Pattern
  numbers: boolean
  lines: boolean
}

const Drawing = memo(function Drawing({
  pattern,
  color,
  numbers = false,
  lines = false,
}: {
  pattern: Pattern
  color: boolean
  numbers?: boolean
  lines?: boolean
}) {
  const { width, height, mmPerPixel, colors, outline, fills, labels } = pattern
  return (
    <svg
      className={color ? 'painting' : 'outline'}
      viewBox={'0 0 ' + width + ' ' + height}
      xmlns="http://www.w3.org/2000/svg"
      aria-label={color ? 'Color reference' : 'Paint by number outline'}
      role="img"
    >
      {color ? (
        <g strokeWidth={1.2} strokeLinejoin="round">
          {fills.map((path, i) => path && <path d={path} key={i} fill={colors[i]} stroke={colors[i]} />)}
          {lines && (
            <path
              d={outline}
              fill="none"
              stroke="#fff"
              strokeOpacity={0.3}
              strokeWidth={0.2 / mmPerPixel}
            />
          )}
        </g>
      ) : (
        <>
          <path
            d={outline}
            fill="none"
            strokeLinejoin="round"
            stroke="#51545b"
            strokeWidth={0.24 / mmPerPixel}
          />
          <rect
            width={width}
            height={height}
            stroke="#51545b"
            strokeWidth={0.48 / mmPerPixel}
            fill="none"
          />
          {numbers && (
            <g
              textAnchor="middle"
              fill="#54575d"
              fontWeight="450"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {labels.map(({ x, y, radius, color }, i) => {
                const size = Math.min(3.55 / mmPerPixel, radius * (color < 9 ? 1.65 : 1.17))
                return (
                  <text key={i} x={x} y={y + size * 0.36} fontSize={size}>
                    {color + 1}
                  </text>
                )
              })}
            </g>
          )}
        </>
      )}
    </svg>
  )
})

const levels = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5]
const limit = (value: number, max: number) => Math.max(-max, Math.min(max, value))
const origin = { x: 0, y: 0 }

export function Studio({
  pattern,
  mode,
  numbers,
  lines,
  source,
  adjustments,
}: ArtProps & ImageProps & { mode: Mode }) {
  const [split, setSplit] = useState(60)
  const [zoom, setZoom] = useState(2)
  const [offset, setOffset] = useState(origin)
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef(origin)
  const scale = levels[zoom]
  const { width, height } = mode === 'Original' ? source : pattern

  function moveSplit(value: number) {
    setSplit(Math.min(99, Math.max(1, value)))
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const rect = frame.current!.getBoundingClientRect()
    if (event.currentTarget.classList.contains('handle')) {
      moveSplit((100 * (event.clientX - rect.left)) / rect.width)
    } else if (scale > 1) {
      setOffset({
        x: limit(event.clientX - drag.current.x, (rect.width * (1 - 1 / scale)) / 2),
        y: limit(event.clientY - drag.current.y, (rect.height * (1 - 1 / scale)) / 2),
      })
    }
  }

  function resize(next: number) {
    setZoom(next)
    const factor = (levels[next] - 1) / (scale - 1)
    setOffset(next <= 2 || zoom <= 2 ? origin : { x: offset.x * factor, y: offset.y * factor })
  }

  const style = {
    '--ratio': width / height,
    '--split': split + '%',
    '--zoom': scale,
    transform: 'translate(' + offset.x + 'px, ' + offset.y + 'px) scale(' + scale + ')',
  } as CSSProperties

  return (
    <>
      <div
        className={'stage' + (scale > 1 ? ' zoomed' : '')}
        onPointerDown={(event) => {
          if (scale <= 1 || event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = { x: event.clientX - offset.x, y: event.clientY - offset.y }
        }}
        onPointerMove={move}
      >
        <div className="paper" style={style}>
          <div className={'art ' + mode.toLowerCase()} ref={frame}>
            {mode === 'Original' && <Original source={source} adjustments={adjustments} />}
            {(mode === 'Outline' || mode === 'Split') && (
              <Drawing pattern={pattern} color={false} numbers={numbers} />
            )}
            {(mode === 'Color' || mode === 'Split') && <Drawing pattern={pattern} color lines={lines} />}
            {mode === 'Split' && (
              <div
                className="handle"
                tabIndex={0}
                role="slider"
                aria-label="Compare color and outline"
                aria-valuenow={Math.round(split)}
                aria-valuemin={1}
                aria-valuemax={99}
                aria-valuetext={Math.round(split) + '% color'}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowLeft') moveSplit(split - 2)
                  if (event.key === 'ArrowRight') moveSplit(split + 2)
                  if (event.key === 'Home') moveSplit(1)
                  if (event.key === 'End') moveSplit(99)
                }}
                onPointerDown={(event) => {
                  event.stopPropagation()
                  event.currentTarget.setPointerCapture(event.pointerId)
                }}
                onPointerMove={move}
                onDoubleClick={() => setSplit(50)}
              >
                <span>
                  <ChevronLeft size={16} />
                  <ChevronRight size={16} />
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="zoom controls">
        <button aria-label="Zoom out" disabled={zoom === 0} onClick={() => resize(zoom - 1)}>
          <Minus />
        </button>
        <button className="percent" aria-label="Reset zoom" onClick={() => resize(2)}>
          {scale * 100}%
        </button>
        <button
          aria-label="Zoom in"
          disabled={zoom === levels.length - 1}
          onClick={() => resize(zoom + 1)}
        >
          <Plus />
        </button>
        <span className="divider" />
        <button aria-label="Fit to view" title="Fit to view" onClick={() => resize(2)}>
          <Maximize />
        </button>
      </div>
      {mode !== 'Original' && (
        <div className="stats">
          {pattern.labels.length} {pattern.labels.length === 1 ? 'region' : 'regions'}
        </div>
      )}
    </>
  )
}

export function PrintPages({ pattern, numbers, lines }: ArtProps) {
  const { width, height, page, mmPerPixel, colors } = pattern
  const style = { width: page.width + 'mm', height: page.height - 0.5 + 'mm' }
  const ratio = Math.min((page.width - 22) / width, (page.height - 85) / height)
  return (
    <div className="print">
      <style>{'@page { size: ' + page.width + 'mm ' + page.height + 'mm; margin: 0; }'}</style>
      <div className="page" style={style}>
        <div style={{ width: width * mmPerPixel + 'mm' }}>
          <Drawing pattern={pattern} color={false} numbers={numbers} />
        </div>
      </div>
      <div className="page reference" style={style}>
        <div style={{ width: width * ratio + 'mm' }}>
          <Drawing pattern={pattern} color lines={lines} />
        </div>
        <div
          className="key"
          style={{ gridTemplateColumns: 'repeat(' + (page.width >= 270 ? 8 : 6) + ', 1fr)' }}
        >
          {colors.map((color, i) => (
            <div key={i}>
              <svg viewBox="0 0 20 20" width="7mm" height="7mm">
                <circle cx="10" cy="10" r="9.75" fill={color} stroke="#0002" strokeWidth="0.5" />
              </svg>
              <b>{i + 1}</b>
              {color}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
