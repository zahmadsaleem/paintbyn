import { useEffect, useRef, useState } from 'react'
import {
  Columns2,
  Image,
  Palette,
  ImageUp,
  LoaderCircle,
  Printer,
  ScanLine,
  Upload,
  X,
} from 'lucide-react'
import { PrintPages, Studio, type Mode } from './Art'
import { Settings } from './Settings'
import {
  imageBlob,
  neutralTones,
  readImage,
  type Options,
  type Pattern,
  type Reply,
  type Request,
  type Source,
} from './pattern'

const views = { Original: Image, Color: Palette, Split: Columns2, Outline: ScanLine }
const defaults: Options = {
  adjustments: neutralTones,
  palette: 16,
  brush: 4,
  paper: 'A4',
}

export default function App() {
  const [mode, setMode] = useState<Mode>('Split')
  const [previousMode, setPreviousMode] = useState<Mode>()
  const [numbers, setNumbers] = useState(true)
  const [lines, setLines] = useState(false)
  const [options, setOptions] = useState(defaults)
  const [source, setSource] = useState<Source>()
  const [pattern, setPattern] = useState<Pattern>()
  const [working, setWorking] = useState(true)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [error, setError] = useState('')
  const [dropping, setDropping] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const worker = useRef<Worker | null>(null)
  const sent = useRef<Source | null>(null)
  const revision = useRef(0)
  const upload = useRef(0)

  function toggleAdjustments() {
    if (previousMode === undefined) {
      setPreviousMode(mode)
      setMode('Original')
    } else {
      if (mode === 'Original') setMode(previousMode)
      setPreviousMode(undefined)
    }
  }

  async function load(file?: File) {
    const current = ++upload.current
    setLoading(true)
    setError('')
    const url = file ? URL.createObjectURL(imageBlob(file)) : './alpine-lake.png'
    try {
      const image = await readImage(url, file?.name ?? 'Alpine lake')
      if (current !== upload.current) return
      setSource(image)
      setOptions((options) => ({ ...options, adjustments: neutralTones }))
      setWorking(true)
      setMode('Split')
      setPreviousMode(undefined)
    } catch (err) {
      if (current === upload.current) {
        setError(
          err instanceof Error && err.name === 'Error'
            ? err.message
            : 'Could not open this image. Try a PNG, JPEG, or WebP file.',
        )
      }
    } finally {
      if (file) URL.revokeObjectURL(url)
      if (current === upload.current) setLoading(false)
    }
  }

  useEffect(() => {
    const processor = new Worker(new URL('./engine/worker.ts', import.meta.url), { type: 'module' })
    worker.current = processor
    processor.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.id !== revision.current) return
      if (data.pattern) {
        setPattern(data.pattern)
        setError('')
      } else {
        setError('Could not make a pattern. Try fewer colors or another image.')
      }
      setFailed(!data.pattern)
      setWorking(false)
    }
    processor.onerror = () => {
      setError('Image processing stopped. Reload the page to try again.')
      setWorking(false)
      setFailed(true)
    }
    load()
    return () => processor.terminate()
  }, [])

  useEffect(() => {
    if (!source) return
    const id = ++revision.current
    const timer = window.setTimeout(
      () => {
        const request: Request = { ...options, id }
        if (source !== sent.current) request.source = source
        worker.current!.postMessage(request)
        sent.current = source
      },
      source === sent.current ? 90 : 0,
    )
    return () => clearTimeout(timer)
  }, [source, options])

  return (
    <div
      className="app"
      onDragOver={(e) => {
        e.preventDefault()
        if (e.dataTransfer.types.includes('Files')) setDropping(true)
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
          setDropping(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDropping(false)
        if (e.dataTransfer.files[0]) load(e.dataTransfer.files[0])
      }}
    >
      <header>
        <h1>
          <img width="36" height="36" src="./mark.svg" alt="" />
          Paintbyn
        </h1>
        <div className="views" role="group" aria-label="Preview mode">
          {(Object.keys(views) as Mode[]).map((name) => {
            const Icon = views[name]
            return (
              <button key={name} aria-pressed={mode === name} onClick={() => setMode(name)}>
                <Icon />
                {name}
              </button>
            )
          })}
        </div>
        <div className="actions">
          <input
            hidden
            ref={fileInput}
            type="file"
            accept="image/*,image/webp,.webp"
            aria-label="Choose image"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) load(file)
              event.target.value = ''
            }}
          />
          <button className="btn" onClick={() => fileInput.current?.click()}>
            <Upload />
            <span>
              Upload<span className="long"> image</span>
            </span>
          </button>
          <button
            className="btn primary"
            disabled={!pattern || loading || working || failed}
            title="Print worksheet and color key"
            onClick={() => window.print()}
          >
            <Printer />
            Print
          </button>
        </div>
      </header>
      <main aria-busy={working || loading} aria-label="Pattern preview">
        {pattern && source && (
          <Studio
            key={source.name}
            pattern={pattern}
            source={source}
            adjustments={options.adjustments}
            mode={mode}
            numbers={numbers}
            lines={lines}
          />
        )}
        {(working || loading) && !failed && !error && (
          <div
            className={'busy' + (pattern ? ' updating' : '')}
            role="status"
            aria-label="Processing image"
          >
            <LoaderCircle />
          </div>
        )}
      </main>
      <Settings
        options={options}
        adjusting={previousMode !== undefined}
        toggleAdjustments={toggleAdjustments}
        landscape={!source || source.width > source.height}
        change={(changes) => {
          setWorking(true)
          setOptions({ ...options, ...changes })
        }}
        colors={typeof options.palette === 'number' ? (pattern?.colors ?? []) : options.palette}
        numbers={numbers}
        toggleNumbers={() => setNumbers(!numbers)}
        lines={lines}
        toggleLines={() => setLines(!lines)}
      />
      {pattern && <PrintPages pattern={pattern} numbers={numbers} lines={lines} />}
      {dropping && (
        <div className="drop">
          <ImageUp size={48} />
          Drop image here
        </div>
      )}
      {error && (
        <div className="error" role="alert">
          {error}
          <button aria-label="Dismiss" onClick={() => setError('')}>
            <X size={18} />
          </button>
        </div>
      )}
    </div>
  )
}
