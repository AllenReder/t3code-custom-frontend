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
  /** (t3code) The walk saves the boxes it stopped at outside this picture. */
  willPaint: () => WeakMap<Element, DOMRect> | undefined
  sample: (source: HTMLCanvasElement | HTMLVideoElement) => void
  /** Marks that a playing video or non-glass canvas was painted behind this glass. */
  markDynamic: () => void
  poke: () => void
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
  sources: Set<HTMLCanvasElement | HTMLVideoElement>
  outside: WeakMap<Element, DOMRect> | undefined
  dynamic: boolean
  settleUntil: number
  lastAnimCheck: number
  wasNearPointer: boolean
}

const SETTLE_MS = 350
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

const wakeEntry = (entry: Entry, settleUntil = 0) => {
  if (paused(entry)) return
  entry.dirty = true
  if (settleUntil) entry.settleUntil = Math.max(entry.settleUntil, settleUntil)
  else entry.lastAnimCheck = -Infinity
  entry.onWake()
}

const sameBox = (a: DOMRect, b: DOMRect) =>
  a.width > 0 && a.height > 0 && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

// (t3code) A line wrap can push another row under the glass. Only a box the
// last walk skipped, still clipping the same rectangle, confines a text edit.
const outsideText = (entry: Entry, text: Text) => {
  if (!entry.outside) return false
  for (let el = text.parentElement; el; el = el.parentElement) {
    const before = entry.outside.get(el)
    if (!before) continue
    const style = getComputedStyle(el)
    return style.overflowX !== 'visible' && style.overflowY !== 'visible' && sameBox(before, el.getBoundingClientRect())
  }
  return false
}

// (t3code) Capture runs before Base UI writes its fade distances. Keep the other
// declarations (including inherited properties) and the pre-scroll clip for comparison.
const viewportSlot = '[data-slot="scroll-area-viewport"]'
const viewportStyle = (box: HTMLElement) => box.style.cssText.replace(
  /((?:^|;\s*)--scroll-area-overflow-[xy]-(?:start|end):\s*)-?\d+(?:\.\d+)?px(?=;|$)/g, '$1',
)
let scrollBoxes = new WeakMap<Node, { rect: DOMRect; style: string }>()

const scrollMutation = (box: HTMLElement) => {
  const before = scrollBoxes.get(box)
  if (!before || !box.isConnected || viewportStyle(box) !== before.style) return null
  const { overflowX, overflowY } = getComputedStyle(box)
  if (overflowX === 'visible' || overflowY === 'visible') return null
  const rect = box.getBoundingClientRect()
  return sameBox(before.rect, rect) ? scrollTouches(box, rect) : null
}

type Changes = Map<Node, ReturnType<typeof scrollTouches> | null>
const onMutations = (records: MutationRecord[]) => {
  if (!activeEntries.size) return
  const targets: Changes = new Map()
  for (const r of records) {
    // (t3code) Setting textContent can replace the text node instead of editing it.
    const t = r.type === 'childList' && r.addedNodes.length === 1 && r.addedNodes[0] instanceof Text &&
      r.removedNodes.length === 1 && r.removedNodes[0] instanceof Text ? r.addedNodes[0] : r.target
    if (isGlassCanvas(t) || targets.get(t) === null) continue
    // (t3code) Base UI mirrors edge flags on the root. Any other mutation to
    // either target takes precedence over scroll bookkeeping in the same batch.
    const name = r.attributeName
    const edge = name && /^data-(?:scrolling|overflow-[xy]-(?:start|end))$/.test(name)
    let box: HTMLElement | null = null
    if (t instanceof HTMLElement && (edge || name === 'style')) {
      if (scrollBoxes.has(t)) box = t
      else if (edge) box = t.querySelector(':scope > ' + viewportSlot)
    }
    if (box && targets.has(t)) continue
    const touches = box && scrollMutation(box)
    if (!touches) scrollBoxes.delete(t)
    targets.set(t, touches)
  }
  if (targets.size) wakeForChanges(targets)
}

const wakeForChanges = (targets: Changes) => {
  for (const entry of activeEntries) {
    const ex = excludeListOf(entry)
    const surfs = surfaceListOf(entry)
    if (!surfs.length) continue
    let hit = false
    for (const [t, touches] of targets) {
      if (excluded(ex, t)) continue
      if (touches) {
        if (!surfs.some((h) => touches(h.querySelector(':scope > canvas') ?? h))) continue
        hit = true
        break
      }
      // (t3code) A sibling chat can stream while this one is still. A change to its
      // outer box can move both chats, so only skip changes inside a separate canvas.
      const element = t instanceof Element ? t : t.parentElement
      const chat = element?.closest('[data-chat-canvas]')
      if (chat && chat !== element && surfs.every((h) => {
        const own = h.closest('[data-chat-canvas]')
        return own && !own.contains(chat) && !chat.contains(own)
      })) continue
      if (t instanceof Text && outsideText(entry, t)) continue
      // Pure style/attribute changes on another glass host (hover swell/transform) only affect
      // this watcher if their bounding boxes overlap the live surface.
      if (t instanceof Element && t.hasAttribute('data-glass-host')) {
        const tr = t.getBoundingClientRect()
        if (!surfs.some((h) => intersects(tr, h.getBoundingClientRect(), 24))) continue
      }
      hit = true
      break
    }
    // (t3code) A mutation needs one capture. Motion and media keep their own frames alive.
    if (hit) wakeEntry(entry)
  }
}

// (t3code) Share the scroller's geometry between static, live and portaled glass.
// A surface can scroll with the box, sit over it, or contain its own scrolling content.
type GlassScroll = (box: Element | null, touches: (element: Element) => boolean) => void
const scrollListeners = new Set<GlassScroll>()
const scrollTouches = (box: Element | null, rect?: DOMRect) =>
  (element: Element) => {
    if (!box || box.contains(element)) return true
    if (element.contains(box)) return false
    return intersects(rect ??= box.getBoundingClientRect(), element.getBoundingClientRect())
  }
const onScroll = (event: Event) => {
  const box = event.target instanceof Element ? event.target : null
  let rect: DOMRect | undefined
  if (activeEntries.size && box instanceof HTMLElement && box.matches(viewportSlot)) {
    rect = box.getBoundingClientRect()
    scrollBoxes.set(box, { rect, style: viewportStyle(box) })
  }
  const touches = scrollTouches(box, rect)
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
    wakeEntry(entry, now + SETTLE_MS)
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
      wakeEntry(entry, now + SETTLE_MS)
    }
  }
}

/** Something that can change any picture: wake every live glass. */
const wakeAll = () => {
  for (const entry of activeEntries) wakeEntry(entry)
}

// (t3code) An image outside the last capture can acquire its intrinsic size
// after the DOM has settled and move other content into the picture.
const onImageLoad = (event: Event) => {
  if (event.target instanceof HTMLImageElement) wakeForChanges(new Map([[event.target, null]]))
}

// (t3code) play can fire before there is a frame to draw. A paused seek
// also changes the picture without starting a playback loop.
const videoEvents = ['loadeddata', 'playing', 'seeked']
const onVideoFrame = (event: Event) => {
  if (event.target instanceof HTMLVideoElement) notifyLiveGlassDraw(event.target)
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
  for (const type of videoEvents) document.addEventListener(type, onVideoFrame, true)
  document.addEventListener('load', onImageLoad, true)
  document.fonts?.addEventListener('loadingdone', wakeAll)
}

const stopListeningIfIdle = () => {
  if (!listening || activeEntries.size > 0) return
  listening = false
  mo?.disconnect()
  mo = null
  scrollBoxes = new WeakMap()
  window.removeEventListener('animationstart', onAnimStart, { capture: true })
  window.removeEventListener('transitionrun', onAnimStart, { capture: true })
  window.removeEventListener('pointermove', onPointerMove, { capture: true })
  window.removeEventListener('resize', wakeAll)
  for (const type of videoEvents) document.removeEventListener(type, onVideoFrame, true)
  document.removeEventListener('load', onImageLoad, true)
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
export function notifyLiveGlassDraw(source: HTMLCanvasElement | HTMLVideoElement) {
  for (const entry of activeEntries) {
    if (entry.sources.has(source) && !entry.dirty) wakeEntry(entry)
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
    outside: undefined,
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
        // (t3code) The last sampled frame may have preceded the animation's endpoint.
        if (entry.settleUntil) {
          entry.settleUntil = 0
          entry.dirty = true
          return true
        }
      }
      return false
    },
    sample: (source) => {
      if (entry.enabled) entry.sources.add(source)
    },
    willPaint: () => {
      entry.sources.clear()
      entry.dirty = false
      entry.dynamic = false
      entry.outside = entry.enabled ? new WeakMap() : undefined
      return entry.outside
    },
    markDynamic: () => {
      entry.dynamic = true
    },
    poke: () => {
      entry.dirty = true
    },
    setEnabled: (enabled) => {
      if (entry.enabled === enabled) return
      entry.enabled = enabled
      if (enabled) {
        entry.dirty = true
        entry.settleUntil = 0
        activeEntries.add(entry)
        ensureListening()
      } else {
        entry.sources.clear()
        entry.outside = undefined
        activeEntries.delete(entry)
        entry.wasNearPointer = false
        stopListeningIfIdle()
      }
    },
    stop: () => {
      if (entry.enabled) {
        entry.enabled = false
        entry.sources.clear()
        entry.outside = undefined
        activeEntries.delete(entry)
        stopListeningIfIdle()
      }
    },
  }
}
