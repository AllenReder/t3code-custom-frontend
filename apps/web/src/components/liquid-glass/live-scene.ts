// @ts-nocheck
'use client'

// (t3code) A completed refraction capture owns its sources until the next successful
// capture or until the reader goes away. A rim looking around never subscribes.
type Source = HTMLCanvasElement | HTMLVideoElement
type Capture = {
  root: Element
  region?: Rect
  seen: WeakMap<Element, DOMRect | undefined>
  outside: WeakMap<Element, DOMRect>
  absolute?: WeakSet<Element>
  sources: Set<Source>
  nested: boolean
  dynamic: boolean
}

export type LiveWatcher = {
  sees: (box: Element) => boolean
  /** (t3code) A nested control keeps its scroll cadence. The scroll-end wake flushes the latest parent. */
  shouldRead: (now: number, last: number, scrollingUnder?: boolean) => boolean
  readonly sources: ReadonlySet<Source>
  begin: (root: Element, region?: Rect) => Capture | undefined
  commit: (capture: Capture) => void
  /** True while the scene behind this glass is changing or settling. */
  active: (now?: number, motionOnly?: boolean) => boolean
  /** (t3code) The walk saves the boxes it stopped at outside this picture. */
  willPaint: () => WeakMap<Element, DOMRect> | undefined
  sample: (source: HTMLCanvasElement | HTMLVideoElement) => void
  /** Marks that a playing video or non-glass canvas was painted behind this glass. */
  markDynamic: () => void
  poke: () => void
  /** Enables or disables watching (disabled while hidden or not live). */
  setEnabled: (enabled: boolean, mode?: 'auto' | 'live') => void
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
  auto: boolean
  capture?: Capture
  sources: Set<Source>
  outside: WeakMap<Element, DOMRect> | undefined
  dynamic: boolean
  settleUntil: number
  movingUntil?: WeakMap<Element, number>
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

export const isGlassCanvas = (node: Node) =>
  node instanceof HTMLCanvasElement && !!node.parentElement?.matches('[data-glass-host], [data-glass-popup], [data-glass-anchor]')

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

// (t3code) A wide viewport can run under a toolbar while its single content
// column misses the picture. Test both ends so entering and leaving still wake it.
const seesScroll = (entry: Entry, box: Element) => {
  const c = entry.capture
  if (!entry.auto || !c) return true
  if (!c.seen.has(box)) return false
  const child = box.firstChild
  if (!c.region || child !== box.lastChild || !(child instanceof Element) || !c.outside.has(child)) return true
  const rect = child.getBoundingClientRect()
  return rect.width <= 1 || rect.height <= 1 || intersects(rect, c.region)
}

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
    // (t3code) A childList record names the parent. Scripted animations on
    // inserted children have no start event. CSS motion already has one.
    if (r.type === 'childList') {
      for (const node of r.addedNodes) {
        if (!(node instanceof Element) || !node.isConnected) continue
        for (const animation of node.getAnimations({ subtree: true })) {
          if (animation instanceof CSSTransition || animation instanceof CSSAnimation) continue
          const target = (animation.effect as KeyframeEffect | null)?.target
          if (target && animation.playState === 'running') targets.set(target, null)
        }
      }
    }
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

// (t3code) Keep both ends of a move. The old walk knows what can leave the
// picture. A box newly shown or moved into it was absent from that walk.
const affectsCapture = (entry: Entry, target: Node) => {
  const c = entry.capture
  if (!c || !c.region) return true
  const el = target instanceof Element ? target : target.parentElement
  if (!el || el.contains(c.root)) return true
  if (!c.root.contains(el)) return false
  if (c.seen.has(el)) return true
  for (let box: Element | null = el; box; box = box.parentElement) {
    const previous = c.outside.get(box)
    if (!previous) continue
    // A changed row outside the picture can push its next sibling into view.
    const now = box.getBoundingClientRect()
    if (intersects(now, c.region)) return true
    // (t3code) Margins can move a visible sibling without resizing this box.
    // A box that stayed absolutely positioned was out of flow at both ends.
    if (now.width === previous.width && now.height === previous.height) {
      return target === box && !(c.absolute?.has(box) && getComputedStyle(box).position === 'absolute')
    }
    // (t3code) In a block scroller, text growing down from the last row
    // below the viewport has no following sibling to push into the picture.
    const parent = box.parentElement
    if (!(target instanceof Text) || el !== box || parent?.lastChild !== box ||
        now.width !== previous.width || now.left !== previous.left || now.top !== previous.top ||
        previous.height <= 1 || now.height <= previous.height) return true
    const viewport = c.seen.get(parent)
    if (!viewport || now.top < viewport.bottom || !sameBox(viewport, parent.getBoundingClientRect())) return true
    const style = getComputedStyle(parent)
    return style.display !== 'block' || style.writingMode !== 'horizontal-tb' ||
      (style.overflowY !== 'auto' && style.overflowY !== 'scroll')
  }
  return intersects(el.getBoundingClientRect(), c.region)
}

// (t3code) A skipped neighbour's fade cannot affect the picture. Geometry
// changes can still move the glass, and controls can read their own popup.
const skippedFade = (entry: Entry, target: Element) => {
  const skipped = target.closest('[data-glass-skip]')
  return !!skipped && !!entry.capture && entry.capture.root.contains(skipped) &&
    !skipped.hasAttribute('data-glass-popup') && !entry.capture.seen.has(skipped)
}

const wakeForChanges = (targets: Changes) => {
  for (const entry of activeEntries) {
    const ex = excludeListOf(entry)
    const surfs = surfaceListOf(entry)
    if (!surfs.length) continue
    let hit = false
    let animation = false
    for (const [t, touches] of targets) {
      if (excluded(ex, t)) continue
      if (touches) {
        // The scroll event already reached descendants, including Settings' carried controls.
        if (entry.auto && (surfs.every((h) => t.contains(h)) || (entry.capture && !entry.capture.seen.has(t as Element)))) continue
        if (!surfs.some((h) => touches(h.querySelector(':scope > canvas') ?? h))) continue
        hit = true
        if (!entry.auto) break
        continue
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
      if (entry.auto) {
        if (!affectsCapture(entry, t)) continue
        // (t3code) A later mutation in this batch may start a Web Animation
        // without a CSS start event, even when a static change already woke us.
        hit = true
        if (!element?.getAnimations().some((a) => a.playState === 'running' &&
          !(a instanceof CSSTransition && a.transitionProperty === 'opacity' && skippedFade(entry, element)))) continue
        animation = true
        break
      }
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
    if (hit) wakeEntry(entry, animation ? performance.now() + ANIM_POLL_MS : 0)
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
  const fade = e instanceof TransitionEvent && e.propertyName === 'opacity'
  const now = performance.now()
  let targetRect: DOMRect | undefined
  for (const entry of activeEntries) {
    const ex = excludeListOf(entry)
    const surfs = surfaceListOf(entry)
    if (!surfs.length || excluded(ex, target)) continue
    targetRect ??= target.getBoundingClientRect()
    if (targetRect.width <= 0 && targetRect.height <= 0) continue
    if (!surfs.some((h) => intersects(targetRect!, h.getBoundingClientRect(), 24))) continue
    if (fade && skippedFade(entry, target)) continue
    // (t3code) Stream indicators can disappear after one frame. Check them
    // on the normal animation poll, keeping the grace period for a running
    // transform that can leave the region and come back. Opacity cannot move it.
    if (entry.auto && !fade) {
      entry.movingUntil ??= new WeakMap()
      entry.movingUntil.set(target, now + SETTLE_MS)
    }
    wakeEntry(entry, now + (entry.auto ? ANIM_POLL_MS : SETTLE_MS))
  }
}

const onPointerMove = (e: PointerEvent) => {
  if (!activeEntries.size || e.target === lastPointerTarget) return
  lastPointerTarget = e.target
  const target = e.target instanceof Node ? e.target : null
  const now = performance.now()
  for (const entry of activeEntries) {
    if (entry.auto) continue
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

const hasExternalRunningAnimation = (entry: Entry, now: number) => {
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
    if (anim instanceof CSSTransition && anim.transitionProperty === 'opacity' && skippedFade(entry, target)) continue
    if ((entry.movingUntil?.get(target) ?? 0) > now) return true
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
const readers = new WeakMap<Source, Set<Entry>>()
const subscribe = (entry: Entry, source: Source) => {
  let set = readers.get(source)
  if (!set) readers.set(source, (set = new Set()))
  set.add(entry)
}
const replaceSources = (entry: Entry, sources: Set<Source>) => {
  for (const old of entry.sources) if (!sources.has(old)) readers.get(old)?.delete(entry)
  for (const next of sources) if (!entry.sources.has(next)) subscribe(entry, next)
  entry.sources = sources
}

export function notifyLiveGlassDraw(source: Source) {
  const set = readers.get(source)
  if (set) for (const entry of set) if (!entry.dirty) wakeEntry(entry)
}

export function watchLiveScene(
  exclude: () => (Element | null | undefined)[],
  onWake: () => void,
  surfaces: () => (Element | null | undefined)[] = exclude,
  mode: 'auto' | 'live' = 'live',
): LiveWatcher {
  const entry: Entry = {
    exclude,
    surfaces,
    onWake,
    enabled: false,
    auto: mode === 'auto',
    dirty: true,
    sources: new Set(),
    outside: undefined,
    dynamic: false,
    settleUntil: 0,
    lastAnimCheck: 0,
    wasNearPointer: false,
  }
  let stopped = false
  const disable = () => {
    if (!entry.enabled) return
    entry.enabled = false
    replaceSources(entry, new Set())
    entry.capture = undefined
    entry.movingUntil = undefined
    entry.outside = undefined
    entry.dynamic = false
    entry.wasNearPointer = false
    activeEntries.delete(entry)
    stopListeningIfIdle()
  }
  return {
    sees: (box) => seesScroll(entry, box),
    shouldRead(now, last, scrollingUnder) {
      if (entry.auto && scrollingUnder && entry.capture?.nested && now - last < 120 && !entry.dynamic && !entry.settleUntil) return false
      return this.active(now)
    },
    get sources() { return entry.sources },
    begin: (root, region) => entry.enabled
      ? { root, region, seen: new WeakMap(), outside: new WeakMap(), sources: new Set(), nested: false, dynamic: false }
      : undefined,
    commit: (capture) => {
      if (!entry.enabled) return
      replaceSources(entry, capture.sources)
      entry.capture = capture
      entry.outside = capture.outside
      const starting = capture.dynamic && !entry.dynamic
      entry.dynamic = capture.dynamic
      entry.dirty = false
      if (starting) entry.onWake()
    },
    active: (now = performance.now(), motionOnly = false) => {
      if (!entry.enabled || (entry.auto && (motionOnly || !entry.dirty) && !entry.dynamic && !entry.settleUntil) || paused(entry)) return false
      if (entry.dirty || entry.dynamic || now < entry.settleUntil) return true
      if (now - entry.lastAnimCheck >= ANIM_POLL_MS) {
        entry.lastAnimCheck = now
        if (hasExternalRunningAnimation(entry, now)) {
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
      if (entry.enabled) {
        entry.sources.add(source)
        subscribe(entry, source)
      }
    },
    willPaint: () => {
      replaceSources(entry, new Set())
      entry.capture = undefined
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
    setEnabled: (enabled, next = mode) => {
      entry.auto = next === 'auto'
      if (!enabled || stopped) return disable()
      if (entry.enabled) return
      entry.enabled = true
      entry.dirty = true
      entry.settleUntil = 0
      activeEntries.add(entry)
      ensureListening()
    },
    stop: () => {
      stopped = true
      disable()
    },
  }
}
