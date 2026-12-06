import { useEffect, useRef, useState, type DragEvent } from 'react'
import { PHOTO_RULES, stepData } from '@/api/hostRules'
import { Button, Icon, IconButton, PhotoBox, TextField } from '@/components/ui'
import type { Photo } from '@/lib/types'
import { cn } from '@/lib/cn'
import { StepFrame, useEditor, useStepForm } from './EditorContext'

interface Tile {
  key: string
  id: string
  caption: string
  url?: string
  tint: string
  status: 'ready' | 'uploading' | 'error'
  progress: number
  error?: string
  name: string
}

const TINTS = ['#B8C2CF', '#CDBFA8', '#A9B7AE', '#C9B2A6', '#B4B9C9', '#D1C6B1', '#A6B4BF', '#C2B9A2']
let seq = 0

function readImage(url: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight })
    img.onerror = () => reject(new Error('unreadable'))
    img.src = url
  })
}

const mb = (n: number) => (n / 1024 / 1024).toFixed(1)

/** Step 4: drop zone, tiles with progress, cover, captions, order. */
export function PhotosStep() {
  const { detail } = useEditor()
  const f = useStepForm(4, stepData(detail.stay, 4) as { photos: Photo[] })
  const [tiles, setTiles] = useState<Tile[]>(() =>
    detail.stay.photos.map((p) => ({ key: p.id, id: p.id, caption: p.caption, url: p.url, tint: p.tint, status: 'ready' as const, progress: 100, name: p.caption })),
  )
  const [over, setOver] = useState(false)
  const [dragKey, setDragKey] = useState<string | null>(null)
  const [announce, setAnnounce] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const timers = useRef(new Map<string, ReturnType<typeof setInterval>>())
  const lastSig = useRef('')
  const set = f.set

  // Save only the ready photos, when they or their captions or order change.
  useEffect(() => {
    const ready = tiles.filter((t) => t.status === 'ready')
    const sig = ready.map((t) => `${t.id}|${t.caption}`).join('~')
    if (lastSig.current === '') lastSig.current = sig // first render: same as saved
    if (sig === lastSig.current) return
    lastSig.current = sig
    set({ photos: ready.map((t) => ({ id: t.id, caption: t.caption, url: t.url, tint: t.tint })) })
  }, [tiles, set])

  useEffect(() => {
    const m = timers.current
    return () => m.forEach((t) => clearInterval(t))
  }, [])

  const ready = tiles.filter((t) => t.status === 'ready')
  const uploading = tiles.filter((t) => t.status === 'uploading')
  const active = ready.length + uploading.length
  const need = Math.max(0, PHOTO_RULES.min - ready.length)

  const patch = (key: string, p: Partial<Tile>) => setTiles((ts) => ts.map((t) => (t.key === key ? { ...t, ...p } : t)))

  function addFiles(list: FileList | File[]) {
    const files = Array.from(list)
    let count = active
    for (const file of files) {
      const key = `n${++seq}-${Date.now()}`
      const base = { key, id: `ph-${key}`, caption: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), tint: TINTS[(count + seq) % TINTS.length], name: file.name, progress: 0 }
      let error: string | undefined
      if (!PHOTO_RULES.types.includes(file.type)) error = `Use ${PHOTO_RULES.typeText}. This file is ${file.type ? file.type.replace('image/', '').toUpperCase() : 'not a photo'}.`
      else if (file.size > PHOTO_RULES.maxBytes) error = `This file is ${mb(file.size)} MB. Use 10 MB or less.`
      else if (count >= PHOTO_RULES.max) error = `You can add ${PHOTO_RULES.max} photos at most. Remove one first.`
      if (error) {
        setTiles((ts) => [...ts, { ...base, status: 'error', error }])
        continue
      }
      count++
      const url = URL.createObjectURL(file)
      setTiles((ts) => [...ts, { ...base, url, status: 'uploading' }])
      readImage(url).then(
        ({ w }) => {
          if (w < PHOTO_RULES.minWidth) {
            patch(key, { status: 'error', error: `This photo is ${w} px wide. Use ${PHOTO_RULES.minWidth} px or more.`, url: undefined })
            URL.revokeObjectURL(url)
            return
          }
          // Fake upload: the mock API has no file store.
          const t = setInterval(() => {
            setTiles((ts) =>
              ts.map((x) => {
                if (x.key !== key) return x
                const p = Math.min(100, x.progress + 10 + Math.round(Math.random() * 18))
                if (p >= 100) {
                  clearInterval(t)
                  timers.current.delete(key)
                  return { ...x, progress: 100, status: 'ready' }
                }
                return { ...x, progress: p }
              }),
            )
          }, 200)
          timers.current.set(key, t)
        },
        () => {
          patch(key, { status: 'error', error: 'We cannot read this file. Pick another photo.', url: undefined })
          URL.revokeObjectURL(url)
        },
      )
    }
  }

  function remove(key: string) {
    const t = tiles.find((x) => x.key === key)
    clearInterval(timers.current.get(key))
    timers.current.delete(key)
    setTiles((ts) => ts.filter((x) => x.key !== key))
    setAnnounce(`${t?.name ?? 'Photo'} removed.`)
  }

  function move(key: string, to: number) {
    setTiles((ts) => {
      const readyKeys = ts.filter((t) => t.status === 'ready')
      const from = readyKeys.findIndex((t) => t.key === key)
      if (from < 0 || to < 0 || to >= readyKeys.length || from === to) return ts
      const item = readyKeys[from]
      const rest = readyKeys.filter((t) => t.key !== key)
      rest.splice(to, 0, item)
      setAnnounce(`${item.caption || item.name} is now photo ${to + 1} of ${readyKeys.length}${to === 0 ? ', the cover' : ''}.`)
      return [...rest, ...ts.filter((t) => t.status !== 'ready')]
    })
  }

  function onDropTile(e: DragEvent, targetKey: string) {
    e.preventDefault()
    if (!dragKey || dragKey === targetKey) return
    const idx = ready.findIndex((t) => t.key === targetKey)
    move(dragKey, idx)
    setDragKey(null)
  }

  function next() {
    if (uploading.length) return f.setErrors({ photos: 'Wait for the uploads to finish. Then select Next.' })
    return f.next()
  }

  return (
    <StepFrame
      step={4}
      intro={`Add ${PHOTO_RULES.min} photos or more. Show every room. Drag a photo to change the order. The first photo is the cover.`}
      onNext={next}
      busy={f.busy}
      onBack={f.back}
    >
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className={cn('text-number text-[40px] leading-none', need > 0 ? 'text-warning' : 'text-success')}>
          {ready.length} {ready.length === 1 ? 'photo' : 'photos'}
        </span>
        <span className="text-[15px] text-ink-2" aria-live="polite">
          {need > 0 ? `You need ${need} more. Add ${PHOTO_RULES.min} photos or more.` : `Enough to send for review. You can add up to ${PHOTO_RULES.max}.`}
        </span>
      </div>
      {f.errors.photos ? (
        <p role="alert" data-error="true" tabIndex={-1} className="-mt-4 text-[14px] font-medium text-error">
          {f.errors.photos}
        </p>
      ) : null}

      <div
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault()
            setOver(true)
          }
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return
          e.preventDefault()
          setOver(false)
          addFiles(e.dataTransfer.files)
        }}
        className={cn('flex flex-col items-center gap-2 rounded-md border border-dashed px-6 py-9 text-center transition-colors', over ? 'border-ink bg-stone-deep' : 'border-ink-2 bg-stone')}
      >
        <Icon name="upload" size={24} />
        <p className="text-[16px] font-semibold">Drop photos here or choose files</p>
        <p className="text-[14px] text-ink-2">
          {PHOTO_RULES.typeText}. 10 MB at most. {PHOTO_RULES.minWidth} pixels wide or more.
        </p>
        <Button variant="secondary" onClick={() => input.current?.click()} className="mt-1">
          Choose files
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-label="Photo files"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>

      {tiles.length ? (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
          {tiles.map((t) => {
            const idx = ready.findIndex((x) => x.key === t.key)
            return (
              <li
                key={t.key}
                draggable={t.status === 'ready'}
                onDragStart={() => setDragKey(t.key)}
                onDragEnd={() => setDragKey(null)}
                onDragOver={(e) => dragKey && e.preventDefault()}
                onDrop={(e) => onDropTile(e, t.key)}
                className={cn('flex min-w-0 flex-col gap-2', dragKey === t.key && 'opacity-40')}
              >
                {t.status === 'ready' ? (
                  <p className="flex h-6 items-center gap-2 text-[13px] text-ink-2">
                    {idx === 0 ? <span className="rounded-[3px] bg-ink px-2 py-0.5 text-[12px] font-bold text-white">Cover</span> : <span className="tabular">Photo {idx + 1}</span>}
                    <span aria-hidden="true" className="ml-auto cursor-grab text-muted">
                      <Icon name="drag" size={18} />
                    </span>
                  </p>
                ) : (
                  <p className="h-6" aria-hidden="true" />
                )}
                {t.status === 'error' ? (
                  <div role="alert" className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-sm border border-error bg-error-tint p-3 text-center text-[14px] font-semibold text-error">
                    <Icon name="alert" size={22} />
                    {t.error}
                  </div>
                ) : (
                  <PhotoBox photo={{ id: t.id, caption: t.caption || t.name, url: t.url, tint: t.tint }} showCaption={false} className={cn(t.status === 'uploading' && 'opacity-70')} />
                )}
                {t.status === 'uploading' ? (
                  <>
                    <div role="progressbar" aria-label={`Uploading ${t.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={t.progress} className="h-1 overflow-hidden rounded-full bg-stone-deep">
                      <div className="h-full bg-ink transition-[width] duration-200" style={{ width: `${t.progress}%` }} />
                    </div>
                    <p className="truncate text-[13px] text-ink-2">
                      {t.name}, <span className="tabular">{t.progress}%</span>
                    </p>
                    <Button variant="link" size="sm" onClick={() => remove(t.key)} className="self-start text-[13px]">
                      Cancel upload
                    </Button>
                  </>
                ) : t.status === 'error' ? (
                  <>
                    <p className="truncate text-[13px] text-ink-2">{t.name}</p>
                    <Button variant="link" size="sm" onClick={() => remove(t.key)} className="self-start text-[13px]">
                      Remove
                    </Button>
                  </>
                ) : (
                  <>
                    <TextField
                      label="Caption"
                      value={t.caption}
                      onChange={(e) => patch(t.key, { caption: e.target.value })}
                      maxLength={80}
                      className="h-10 text-[15px]"
                      placeholder="For example: Living room"
                    />
                    <div className="-ml-2 flex items-center">
                      <IconButton icon="chevL" size={36} label={`Move ${t.caption || t.name} earlier`} disabled={idx === 0} onClick={() => move(t.key, idx - 1)} />
                      <IconButton icon="chevR" size={36} label={`Move ${t.caption || t.name} later`} disabled={idx === ready.length - 1} onClick={() => move(t.key, idx + 1)} />
                      <IconButton icon="trash" size={36} label={`Remove ${t.caption || t.name}`} onClick={() => remove(t.key)} className="ml-auto mr-0" />
                    </div>
                    {idx > 0 ? (
                      <Button variant="link" size="sm" onClick={() => move(t.key, 0)} className="self-start text-[13px]">
                        Set as cover
                      </Button>
                    ) : null}
                  </>
                )}
              </li>
            )
          })}
        </ul>
      ) : null}
    </StepFrame>
  )
}
