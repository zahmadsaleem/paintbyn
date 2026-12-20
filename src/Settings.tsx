import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  ChevronDown,
  File,
  Image,
  Minus,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { neutralTones, pageSize, papers, type Adjustments, type Options, type Paper } from './pattern'
import { paintLab } from './engine/palette'

const presets: Record<string, string[]> = {
  Studio: [
    '#FFFFFF',
    '#FEF0D2',
    '#FFCF33',
    '#FC8528',
    '#DE332B',
    '#A22642',
    '#894363',
    '#614D9B',
    '#86C7E6',
    '#2464B1',
    '#1B3563',
    '#199883',
    '#547C32',
    '#B77742',
    '#684539',
    '#212127',
  ],
  'Earth tones': [
    '#FFFAEC',
    '#FCE3BA',
    '#D0B49A',
    '#E5AF67',
    '#DD804E',
    '#BC5544',
    '#783C35',
    '#AFA877',
    '#717C56',
    '#3D6358',
    '#32434A',
    '#2D2826',
  ],
  Monochrome: ['#FFFFFF', '#DBDBDB', '#B6B6B6', '#929292', '#6D6D6D', '#494949', '#242424', '#000000'],
}
const limit = 32
const isHex = (color: string) => /^#[0-9a-f]{6}$/i.test(color)

function Editor({
  colors,
  index,
  apply,
  close,
}: {
  colors: string[]
  index: number
  apply: (colors: string[]) => void
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [list, setList] = useState(colors)
  const [pasting, setPasting] = useState(false)
  const [text, setText] = useState('')
  const parsed = text
    .trim()
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((token) => '#' + token.replace(/^#/, '').toUpperCase())
  const values = pasting ? parsed : list
  const error =
    values.length < 2 || values.length > limit
      ? 'Choose 2 to 32 paints.'
      : !values.every(isHex)
        ? 'Use six-digit hex colors.'
        : new Set(values).size !== values.length
          ? 'Each paint needs a different color.'
          : ''

  useEffect(() => {
    ref.current!.showModal()
    ref.current!.querySelector<HTMLInputElement>('#paint-' + index)?.select()
  }, [index])

  function edit(i: number, value: string) {
    setList(list.map((color, j) => (i === j ? '#' + value.replace(/^#/, '').toUpperCase() : color)))
  }

  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-labelledby="editor-title"
      onClick={(event) => {
        if (event.target === ref.current) close()
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!error) apply(values)
        }}
      >
        <div className="row">
          <h2 id="editor-title">Edit palette</h2>
          <button type="button" aria-label="Close" onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div className="row editor-tools">
          <span>
            {pasting
              ? 'Enter hex colors separated by commas or spaces.'
              : 'Select a swatch or type a hex color.'}
          </span>
          <button className="link" type="button" onClick={() => setPasting(!pasting)}>
            {pasting ? 'Back' : 'Paste colors'}
          </button>
        </div>
        {pasting ? (
          <textarea
            aria-label="Hex colors"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="#243050, #E96533, #FCF5DC"
          />
        ) : (
          <div className="edit-grid">
            {list.map((color, i) => (
              <div key={i} className="edit-field">
                <label className="swatch" style={swatchStyle(isHex(color) ? color : '#FFFFFF')}>
                  {i + 1}
                  <input
                    type="color"
                    aria-label={'Pick paint ' + (i + 1)}
                    value={isHex(color) ? color : '#ffffff'}
                    onChange={(e) => edit(i, e.target.value)}
                  />
                </label>
                <input
                  type="text"
                  id={'paint-' + i}
                  maxLength={7}
                  value={color}
                  aria-label={'Hex for paint ' + (i + 1)}
                  onChange={(e) => edit(i, e.target.value)}
                />
                <button
                  type="button"
                  disabled={list.length <= 2}
                  aria-label={'Remove paint ' + (i + 1)}
                  onClick={() => setList(list.filter((_, j) => i !== j))}
                >
                  <X size={15} />
                </button>
              </div>
            ))}
            {list.length < limit && (
              <button
                className="add"
                type="button"
                onClick={() => {
                  const extra = Object.values(presets)
                    .flat()
                    .find((color) => !list.includes(color))!
                  setList([...list, extra])
                  requestAnimationFrame(() =>
                    ref.current?.querySelector<HTMLInputElement>('#paint-' + list.length)?.select(),
                  )
                }}
              >
                <Plus size={16} /> Add paint
              </button>
            )}
          </div>
        )}
        <div className="editor-footer">
          <span role="alert">{(!pasting || text.length > 0) && error}</span>
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" disabled={!!error}>
            Apply palette
          </button>
        </div>
      </form>
    </dialog>
  )
}

function swatchStyle(color: string) {
  return { background: color, color: paintLab(color)[0] > 0.61 ? '#131822' : '#fff' }
}

interface Props {
  options: Options
  adjusting: boolean
  toggleAdjustments: () => void
  change: (value: Partial<Options>) => void
  colors: string[]
  landscape: boolean
  numbers: boolean
  toggleNumbers: () => void
  lines: boolean
  toggleLines: () => void
}

function ImageSettings({
  options: { adjustments },
  change,
  adjusting,
  toggleAdjustments,
}: Pick<Props, 'options' | 'change' | 'adjusting' | 'toggleAdjustments'>) {
  const edited = (Object.keys(neutralTones) as (keyof Adjustments)[]).some(
    (key) => adjustments[key] !== neutralTones[key],
  )

  function control(key: keyof Adjustments, name: string) {
    const value = adjustments[key]
    const endpoint = key === 'black' || key === 'white'
    const min = endpoint ? 0 : -100
    const max = endpoint ? 255 : 100
    function update(next: number) {
      // Keep both level sliders on the same 0–255 scale as the endpoints move.
      if (key === 'black') next = Math.min(next, adjustments.white - 1)
      if (key === 'white') next = Math.max(next, adjustments.black + 1)
      if (next !== value) change({ adjustments: { ...adjustments, [key]: next } })
    }
    return (
      <div className="tone">
        <div className="row">
          <label htmlFor={key}>{name}</label>
          <output htmlFor={key}>
            {min < 0 && value > 0 ? '+' : ''}
            {value}
          </output>
        </div>
        <input
          id={key}
          className="slider"
          type="range"
          min={min}
          max={max}
          value={value}
          style={{ '--progress': ((value - min) / (max - min)) * 100 + '%' } as CSSProperties}
          onChange={(event) => update(event.target.valueAsNumber)}
        />
      </div>
    )
  }

  return (
    <section>
      <h2>
        <button
          className={'adjust-toggle' + (edited ? ' edited' : '')}
          aria-controls="adjustments"
          aria-expanded={adjusting}
          onClick={toggleAdjustments}
        >
          <SlidersHorizontal size={17} />
          Adjust image
          <ChevronDown size={17} />
        </button>
      </h2>
      <div id="adjustments" hidden={!adjusting}>
        {control('brightness', 'Brightness')}
        {control('contrast', 'Contrast')}
        <div className="row">
          <h3>Levels</h3>
          <button
            className="link"
            disabled={!edited}
            onClick={() => change({ adjustments: neutralTones })}
          >
            <RotateCcw size={14} />
            Reset image
          </button>
        </div>
        {control('black', 'Black point')}
        {control('midtones', 'Midtones')}
        {control('white', 'White point')}
      </div>
    </section>
  )
}

export function Settings({
  options,
  adjusting,
  toggleAdjustments,
  change,
  colors,
  landscape,
  numbers,
  toggleNumbers,
  lines,
  toggleLines,
}: Props) {
  const [editing, setEditing] = useState<number | null>(null)
  const [custom, setCustom] = useState<string[]>()
  const [autoCount, setAutoCount] = useState<number>()
  const { paper, brush, palette } = options
  const fromImage = typeof palette === 'number'
  const mode = fromImage
    ? 'From image'
    : (Object.keys(presets).find((key) => presets[key] === palette) ?? 'Custom')
  const count = fromImage ? palette : colors.length
  const dimensions = pageSize(paper, landscape)
  return (
    <aside>
      <ImageSettings
        options={options}
        change={change}
        adjusting={adjusting}
        toggleAdjustments={toggleAdjustments}
      />
      <section className="palette-section">
        <div className="row">
          <h2>Palette</h2>
          <button className="link" onClick={() => setEditing(-1)} disabled={!colors.length}>
            <Pencil size={14} />
            Edit
          </button>
        </div>
        <label className="select">
          {fromImage ? <Image /> : <Palette />}
          <span>{mode}</span>
          <ChevronDown />
          <select
            value={mode}
            aria-label="Palette"
            onChange={(e) => {
              const value = e.target.value
              if (fromImage) setAutoCount(count)
              if (value === 'Custom') {
                if (custom) change({ palette: custom })
                else setEditing(-1)
              } else change({ palette: presets[value] ?? autoCount ?? Math.max(2, count) })
            }}
          >
            <option>From image</option>
            {Object.keys(presets).map((name) => (
              <option key={name}>{name}</option>
            ))}
            <option value="Custom">{custom ? 'Custom palette' : 'Custom palette…'}</option>
          </select>
        </label>
        <div className="row color-count">
          <span>
            {fromImage && colors.length > 0 && colors.length < count ? 'Max colors' : 'Colors'}
          </span>
          {fromImage ? (
            <div className="stepper controls">
              <button
                aria-label="Fewer colors"
                disabled={count <= 2}
                onClick={() => change({ palette: count - 1 })}
              >
                <Minus />
              </button>
              <output aria-label="Color count">{count}</output>
              <button
                aria-label="More colors"
                disabled={count >= limit}
                onClick={() => change({ palette: count + 1 })}
              >
                <Plus />
              </button>
            </div>
          ) : (
            <span>{count}</span>
          )}
        </div>
        <div className={'swatches' + (colors.length > 16 ? ' compact' : '')}>
          {colors.map((color, i) => (
            <button
              key={i}
              className="swatch"
              style={swatchStyle(color)}
              title={'Edit paint ' + (i + 1) + ' · ' + color}
              aria-label={'Edit paint ' + (i + 1) + ' ' + color}
              onClick={() => setEditing(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </section>

      <section>
        <div className="row">
          <h2>
            <label htmlFor="brush">Brush size</label>
          </h2>
          <output htmlFor="brush" className="brush-value">
            {brush} mm
          </output>
        </div>
        <input
          className="slider"
          type="range"
          min={2}
          max={12}
          id="brush"
          value={brush}
          aria-valuetext={brush + ' millimeters'}
          style={{ '--progress': (brush - 2) * 10 + '%' } as CSSProperties}
          onChange={(e) => change({ brush: +e.target.value })}
        />
        <div className="row ends">
          <span>Fine</span>
          <span>Broad</span>
        </div>
      </section>

      <section>
        <h2>Paper size</h2>
        <label className="select">
          <File />
          <span>{paper}</span>
          <small>
            {dimensions.width} × {dimensions.height} mm
          </small>
          <ChevronDown />
          <select
            value={paper}
            aria-label="Paper size"
            onChange={(e) => change({ paper: e.target.value as Paper })}
          >
            {Object.keys(papers).map((key) => (
              <option key={key}>{key}</option>
            ))}
          </select>
        </label>
        <button
          role="switch"
          aria-checked={numbers}
          className="row display-option"
          onClick={toggleNumbers}
        >
          Show numbers <span className="toggle" />
        </button>
        <button
          role="switch"
          aria-checked={lines}
          className="row display-option"
          onClick={toggleLines}
          title="Show region boundaries on the color reference"
        >
          Show lines <span className="toggle" />
        </button>
      </section>

      {editing !== null && (
        <Editor
          colors={colors}
          index={editing}
          close={() => setEditing(null)}
          apply={(palette) => {
            if (fromImage) setAutoCount(count)
            setCustom(palette)
            change({ palette })
            setEditing(null)
          }}
        />
      )}
    </aside>
  )
}
