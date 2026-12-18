// @ts-nocheck
'use client'

// (t3code) What wakes `live` glass. Live glass (popups, menus) used to read the page again every
// frame while open, even with nothing behind it changing. It now reads it only while something
// may have: a DOM change, a scroll, a CSS animation or transition, the pointer near it (hover
// styles), a font load, a playing video or canvas behind it, or glass under it drawing. Once that
// has settled it draws nothing.

export type LiveWatcher = {
  /** True while the scene behind this glass is changing or settling. */
  active: (now?: number) => boolean
  /** Clears per-paint dirty/dynamic flags right before taking a snapshot. */
  willPaint: () => void
  sample: (canvas: HTMLCanvasElement) => void
  /** Marks that a playing video or non-glass canvas was painted behind this glass. */
  markDynamic: () => void
  /** Forces a repaint + settle window (e.g. when becoming visible or live). */
  poke: (ms?: number) => void
  /** Enables or disables watching (disabled while hidden or not live). */
  setEnabled: (enabled: boolean) => void
  /** Permanently tears down the watcher. */
  stop: () => void
}

type Rect = { left: number; top: number; right: number; bottom: number }

type Entry = {
  exclude: () => (Element | null | undefined)[]
  surfaces: () => (Element | null | undefined)[]
  onWake: () => void
  enabled: boolean
  dirty: boolean
  sources: Set<HTMLCanvasElement>
  dynamic: boolean
  settleUntil: number
  lastAnimCheck: number
  wasNearPointer: boolean
}

const SETTLE_MS = 350
const SCROLL_SETTLE_MS = 180
const ANIM_POLL_MS = 100
const POINTER_PAD = 80

const activeEntries = new Set<Entry>()
let mo: MutationObserver | null = null
let listening = false
let lastPointerTarget: EventTarget | null = null

const intersects = (a: Rect, b: Rect, pad = 0) =>
  a.right + pad > b.left && a.left - pad < b.right && a.bottom + pad > b.top && a.top - pad < b.bottom

const excludeListOf = (entry: Entry) => entry.exclude().filter((el): el is Element => !!el)
const surfaceListOf = (entry: Entry) => entry.surfaces().filter((el): el is Element => !!el)

const excluded = (hosts: Element[], target: Node) => hosts.some((el) => el.contains(target))

const isGlassCanvas = (node: Node) =>
  node instanceof HTMLCanvasElement && !!node.parentElement?.hasAttribute('data-glass-host')

const paused = (entry: Entry) =>
  surfaceListOf(entry).every((host) => host.closest('[inert], [data-glass-pause]'))

const wakeEntry = (entry: Entry, settleMs: number, now = performance.now()) => {
  if (paused(entry)) return
  entry.dirty = true
  const until = now + settleMs
  if (until > entry.settleUntil) entry.settleUntil = until
  entry.onWake()
}

const onMutations = (records: MutationRecord[]) => {
  if (!activeEntries.size) return
  const targets = new Set<Node>()
  for (const r of records) {
    const t = r.target
    if (isGlassCanvas(t)) continue
    targets.add(t)
  }
  if (!targets.size) return
  const now = performance.now()
  for (const entry of activeEntries) {
    const ex = excludeListOf(entry)
    const surfs = surfaceListOf(entry)
    if (!surfs.length) continue
    let hit = false
    for (const t of targets) {
      if (excluded(ex, t)) continue
      // (t3code) A sibling chat can stream while this one is still. A change to its
      // outer box can move both chats, so only skip changes inside a separate canvas.
      const element = t instanceof Element ? t : t.parentElement
      const chat = element?.closest('[data-chat-canvas]')
      if (chat && chat !== element && surfs.every((h) => {
        const own = h.closest('[data-chat-canvas]')
        return own && !own.contains(chat) && !chat.contains(own)
      })) continue
      // Pure style/attribute changes on another glass host (hover swell/transform) only affect
      // this watcher if their bounding boxes overlap the live surface.
      if (t instanceof Element && t.hasAttribute('data-glass-host')) {
        const tr = t.getBoundingClientRect()
        if (!surfs.some((h) => intersects(tr, h.getBoundingClientRect(), 24))) continue
      }
      hit = true
      break
    }
    if (hit) wakeEntry(entry, SETTLE_MS, now)
  }
}

// (t3code) Share the scroller's geometry between static, live and portaled glass.
// A surface can scroll with the box, sit over it, or contain its own scrolling content.
type GlassScroll = (box: Element | null, touches: (element: Element) => boolean) => void
const scrollListeners = new Set<GlassScroll>()
const onScroll = (event: Event) => {
  const box = event.target instanceof Element ? event.target : null
  let rect: DOMRect | undefined
  const touches = (element: Element) => {
    if (!box || box.contains(element)) return true
    if (element.contains(box)) return false
    return intersects(rect ??= box.getBoundingClientRect(), element.getBoundingClientRect())
  }
  for (const listen of scrollListeners) listen(box, touches)
}

export function watchGlassScroll(listener: GlassScroll) {
  if (!scrollListeners.size) window.addEventListener('scroll', onScroll, { passive: true, capture: true })
  scrollListeners.add(listener)
  return () => {
    scrollListeners.delete(listener)
    if (!scrollListeners.size) window.removeEventListener('scroll', onScroll, { capture: true })
  }
}

const onAnimStart = (e: Event) => {
  if (!activeEntries.size || !(e.target instanceof Element)) return
  const target = e.target
  const now = performance.now()
  let targetRect: DOMRect | undefined
  for (const entry of activeEntries) {
    const ex = excludeListOf(entry)
    const surfs = surfaceListOf(entry)
    if (!surfs.length || excluded(ex, target)) continue
    targetRect ??= target.getBoundingClientRect()
    if (targetRect.width <= 0 && targetRect.height <= 0) continue
    if (!surfs.some((h) => intersects(targetRect!, h.getBoundingClientRect(), 24))) continue
    wakeEntry(entry, SETTLE_MS, now)
  }
}

const onPointerMove = (e: PointerEvent) => {
  if (!activeEntries.size || e.target === lastPointerTarget) return
  lastPointerTarget = e.target
  const target = e.target instanceof Node ? e.target : null
  const now = performance.now()
  for (const entry of activeEntries) {
    const ex = excludeListOf(entry)
    const surfs = surfaceListOf(entry)
    if (!surfs.length) continue
    const inside = !!target && excluded(ex, target)
    const near =
      !inside &&
      surfs.some((h) => {
        const r = h.getBoundingClientRect()
        return (
          e.clientX >= r.left - POINTER_PAD &&
          e.clientX <= r.right + POINTER_PAD &&
          e.clientY >= r.top - POINTER_PAD &&
          e.clientY <= r.bottom + POINTER_PAD
        )
      })
    if (near || entry.wasNearPointer) {
      entry.wasNearPointer = near
      wakeEntry(entry, SETTLE_MS, now)
    }
  }
}

/** Something that can change any picture: wake every live glass. */
const wakeAll = () => {
  if (!activeEntries.size) return
  const now = performance.now()
  for (const entry of activeEntries) wakeEntry(entry, SCROLL_SETTLE_MS, now)
}

const ensureListening = () => {
  if (listening || typeof window === 'undefined') return
  listening = true
  mo = new MutationObserver(onMutations)
  // The whole document: a theme is a class on <html>, and styles can arrive in <head>.
  mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true })
  window.addEventListener('animationstart', onAnimStart, { passive: true, capture: true })
  window.addEventListener('transitionrun', onAnimStart, { passive: true, capture: true })
  window.addEventListener('pointermove', onPointerMove, { passive: true, capture: true })
  window.addEventListener('resize', wakeAll, { passive: true })
  window.addEventListener('play', wakeAll, { passive: true, capture: true })
  document.fonts?.addEventListener('loadingdone', wakeAll)
}

const stopListeningIfIdle = () => {
  if (!listening || activeEntries.size > 0) return
  listening = false
  mo?.disconnect()
  mo = null
  window.removeEventListener('animationstart', onAnimStart, { capture: true })
  window.removeEventListener('transitionrun', onAnimStart, { capture: true })
  window.removeEventListener('pointermove', onPointerMove, { capture: true })
  window.removeEventListener('resize', wakeAll)
  window.removeEventListener('play', wakeAll, { capture: true })
  document.fonts?.removeEventListener('loadingdone', wakeAll)
  lastPointerTarget = null
}

const hasExternalRunningAnimation = (entry: Entry) => {
  if (typeof document === 'undefined' || typeof document.getAnimations !== 'function') return true
  const anims = document.getAnimations()
  if (!anims.length) return false
  const ex = excludeListOf(entry)
  const surfs = surfaceListOf(entry)
  if (!surfs.length) return false
  let hostRects: DOMRect[] | undefined
  for (const anim of anims) {
    if (anim.playState !== 'running') continue
    const effect = anim.effect as KeyframeEffect | null
    const target = effect?.target
    if (!(target instanceof Element)) continue
    if (excluded(ex, target)) continue
    if (target === document.documentElement || target === document.body) return true
    const tr = target.getBoundingClientRect()
    if (tr.width <= 0 && tr.height <= 0) continue
    hostRects ??= surfs.map((h) => h.getBoundingClientRect())
    if (hostRects.some((hr) => intersects(tr, hr, 24))) return true
  }
  return false
}

// (t3code) A portal's DOM order need not match its paint order. The last capture
// already resolved stacking, clips, tinted neighbours and the host's exclusions.
export function notifyLiveGlassDraw(canvas: HTMLCanvasElement) {
  for (const entry of activeEntries) {
    if (entry.sources.has(canvas) && !entry.dirty) wakeEntry(entry, 40)
  }
}

export function watchLiveScene(
  exclude: () => (Element | null | undefined)[],
  onWake: () => void,
  surfaces: () => (Element | null | undefined)[] = exclude,
): LiveWatcher {
  const entry: Entry = {
    exclude,
    surfaces,
    onWake,
    enabled: false,
    dirty: true,
    sources: new Set(),
    dynamic: false,
    settleUntil: 0,
    lastAnimCheck: 0,
    wasNearPointer: false,
  }
  return {
    active: (now = performance.now()) => {
      if (!entry.enabled || paused(entry)) return false
      if (entry.dirty || entry.dynamic || now < entry.settleUntil) return true
      if (now - entry.lastAnimCheck >= ANIM_POLL_MS) {
        entry.lastAnimCheck = now
        if (hasExternalRunningAnimation(entry)) {
          entry.settleUntil = now + ANIM_POLL_MS
          return true
        }
      }
      return false
    },
    sample: (canvas) => {
      if (entry.enabled) entry.sources.add(canvas)
    },
    willPaint: () => {
      entry.sources.clear()
      entry.dirty = false
      entry.dynamic = false
    },
    markDynamic: () => {
      entry.dynamic = true
    },
    poke: (ms = SCROLL_SETTLE_MS) => {
      const now = performance.now()
      entry.dirty = true
      entry.settleUntil = Math.max(entry.settleUntil, now + ms)
    },
    setEnabled: (enabled) => {
      if (entry.enabled === enabled) return
      entry.enabled = enabled
      if (enabled) {
        entry.dirty = true
        entry.settleUntil = Math.max(entry.settleUntil, performance.now() + 220)
        activeEntries.add(entry)
        ensureListening()
      } else {
        entry.sources.clear()
        activeEntries.delete(entry)
        entry.wasNearPointer = false
        stopListeningIfIdle()
      }
    },
    stop: () => {
      if (entry.enabled) {
        entry.enabled = false
        entry.sources.clear()
        activeEntries.delete(entry)
        stopListeningIfIdle()
      }
    },
  }
}
