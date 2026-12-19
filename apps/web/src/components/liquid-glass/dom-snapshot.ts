// @ts-nocheck
// dom-snapshot — paints a DOM subtree into a Canvas2D context at its on-screen position.
//
// A WebGL lens cannot read the page's pixels, so glass that bends the page needs the
// page as a texture. This paints a good-enough picture of it: backgrounds (colours,
// gradients and images, with their size, position and repeat), rounded borders, text,
// inline SVG icons, canvases, images and video (with object-fit), backdrop blur and a mask
// that is one gradient (a fade, a progressive blur's bands).
// Siblings are painted in CSS order: negative z-index, content, positioned, positive z-index.
// It is not a browser renderer: no shadows, conic gradients, other masks, rotation or
// ::before/::after. An image from another origin is requested again with CORS; if its
// server does not allow that it is left out, because a canvas such an image has touched
// can never become a WebGL texture. Used by `material="clear"` glass, by GlassBadge and,
// through `drawAround`, for what every rim mirrors of the page around it.
//
// COPY THIS FILE VERBATIM. MIT — https://github.com/bilalgursen/liquid-glass

import { isGlassCanvas, type LiveWatcher } from './live-scene' // (t3code)

type Box = { x: number; y: number; w: number; h: number }
type Drawable = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement
/** A box's corners: one length when the four are alike, else each corner's two radii, clockwise from the top left. */
type Radius = number | { x: number; y: number }[]

const CORNERS = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'] as const

/**
 * The corners of a box as the page rounds them. Four corners alike, in px, are one length, as
 * they always were; a box rounded on one side only (a dome, a bowl) or by a share of its size has
 * each corner's own two radii, which the canvas fits to the box as CSS does.
 */
function radiusOf(style: CSSStyleDeclaration, w: number, h: number): Radius {
  // Four corners alike, each a circle's: the shorthand says so in one read (it is one length then).
  // Anything else, and a browser that gives no shorthand, is read corner by corner as before.
  const all = style.borderRadius
  if (all && !all.includes('%') && !all.includes(' ') && !all.includes('/')) return Math.min(parseFloat(all) || 0, w / 2, h / 2)
  const first = style.borderTopLeftRadius
  if (!first.includes('%') && !first.includes(' ') && first === style.borderTopRightRadius && first === style.borderBottomRightRadius && first === style.borderBottomLeftRadius)
    return Math.min(parseFloat(first) || 0, w / 2, h / 2)
  return CORNERS.map((corner) => {
    const [rx = '0', ry = rx] = style[`border${corner}Radius`].split(' ')
    return { x: Math.max(0, lengthOf(rx, w)), y: Math.max(0, lengthOf(ry, h)) }
  })
}

const isRounded = (radius: Radius) => (typeof radius === 'number' ? radius > 0 : radius.some((corner) => corner.x > 0 && corner.y > 0))
/** The corners of a box `by` px inside this one. */
const insetRadius = (radius: Radius, by: number): Radius =>
  typeof radius === 'number' ? Math.max(0, radius - by) : radius.map((corner) => ({ x: Math.max(0, corner.x - by), y: Math.max(0, corner.y - by) }))

const isVisibleColor = (color: string) =>
  !!color && color !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(color) && !/\/\s*0\)$/.test(color)

/** Splits on a separator that is not inside parentheses: "a(1, 2), b" → ["a(1, 2)", "b"]. */
function splitTop(text: string, separator: string) {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '(') depth++
    else if (ch === ')') depth--
    else if (ch === separator && depth === 0) {
      parts.push(text.slice(start, i))
      start = i + 1
    }
  }
  parts.push(text.slice(start))
  return parts.map((part) => part.trim()).filter(Boolean)
}

/** "40%" or "12px" of a span. */
const lengthOf = (token: string, span: number) => (token.endsWith('%') ? (span * parseFloat(token)) / 100 : parseFloat(token) || 0)

/** One axis of a CSS position ("25%", "12px", "right", "calc(100% - 8px)") inside `free` px of room. */
function along(token: string | undefined, free: number) {
  if (!token) return free / 2
  const calc = /^calc\(([-\d.]+)% ([+-]) ([\d.]+)px\)$/.exec(token)
  if (calc) return (free * Number(calc[1])) / 100 + (calc[2] === '-' ? -1 : 1) * Number(calc[3])
  if (/^-?[\d.]/.test(token)) return lengthOf(token, free)
  return token === 'left' || token === 'top' ? 0 : token === 'right' || token === 'bottom' ? free : free / 2
}

/** `background-position`, `object-position` and a gradient's `at …` as an offset into the free room. */
function placeOf(position: string, freeX: number, freeY: number): [number, number] {
  let [a, b, c, d] = splitTop(position, ' ')
  // "right 10px bottom 20px": offsets measured from the named edges.
  if (d) return [a === 'right' ? freeX - along(b, freeX) : along(b, freeX), c === 'bottom' ? freeY - along(d, freeY) : along(d, freeY)]
  if (a === 'top' || a === 'bottom' || b === 'left' || b === 'right') [a, b] = [b, a]
  return [along(a, freeX), along(b, freeY)]
}

// ── Sources: loading, and keeping the canvas readable ────────────────────────

const verdicts = new WeakMap<Drawable, { key: string; ok: boolean }>()

/**
 * Is this source safe to draw? One image without CORS (or an SVG, in some browsers)
 * taints the whole canvas and WebGL can then no longer read it, so each source is
 * tried once on a 1×1 canvas first. `key` is whatever makes it a different picture.
 */
function isClean(source: Drawable, key = '') {
  const known = verdicts.get(source)
  if (known && known.key === key) return known.ok
  let ok = false
  try {
    const probe = document.createElement('canvas')
    probe.width = probe.height = 1
    const ctx = probe.getContext('2d', { willReadFrequently: true })
    if (ctx) {
      ctx.drawImage(source, 0, 0, 1, 1)
      ctx.getImageData(0, 0, 1, 1)
      ok = true
    }
  } catch {
    // SecurityError: another origin without CORS. InvalidStateError: a broken image.
  }
  verdicts.set(source, { key, ok })
  return ok
}

const waiting = new WeakMap<HTMLImageElement, Set<() => void>>()

/** True once the image can be drawn. Until then `onStale` is called when it arrives. */
function isLoaded(image: HTMLImageElement, onStale?: () => void) {
  if (image.complete) return image.naturalWidth > 0
  if (!onStale) return false
  let callbacks = waiting.get(image)
  if (!callbacks) {
    const pending = (callbacks = new Set())
    waiting.set(image, pending)
    image.addEventListener(
      'load',
      () => {
        waiting.delete(image)
        pending.forEach((notify) => notify())
      },
      { once: true },
    )
  }
  callbacks.add(onStale)
  return false
}

const isSameOrigin = (src: string) => {
  try {
    const url = new URL(src, location.href)
    return url.protocol === 'data:' || url.protocol === 'blob:' || url.origin === location.origin
  } catch {
    return false
  }
}

const copies = new Map<string, HTMLImageElement>()

/** Our own copy of an image by URL: a CSS background, or an <img> the page loaded without CORS. */
function imageCopy(src: string) {
  let image = copies.get(src)
  if (!image) {
    if (copies.size > 200) copies.clear()
    image = new Image()
    if (!isSameOrigin(src)) image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.src = src
    copies.set(src, image)
  }
  return image
}

/** Draws an image or a video frame into its box the way `object-fit` and `object-position` place it. */
function drawFitted(ctx: CanvasRenderingContext2D, source: Drawable, sw: number, sh: number, box: Box, radius: Radius, style: CSSStyleDeclaration) {
  const fit = style.objectFit
  let w = box.w
  let h = box.h
  if (fit !== 'fill') {
    const contain = Math.min(box.w / sw, box.h / sh)
    const k = fit === 'cover' ? Math.max(box.w / sw, box.h / sh) : fit === 'none' ? 1 : fit === 'scale-down' ? Math.min(1, contain) : contain
    w = sw * k
    h = sh * k
  }
  const [ox, oy] = placeOf(style.objectPosition, box.w - w, box.h - h)
  const clips = isRounded(radius) || w > box.w + 0.5 || h > box.h + 0.5
  if (clips) {
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(box.x, box.y, box.w, box.h, radius)
    ctx.clip()
  }
  ctx.drawImage(source, box.x + ox, box.y + oy, w, h)
  if (clips) ctx.restore()
}

const svgCache = new WeakMap<Element, { key: string; image: HTMLImageElement }>()
// (t3code) Virtual rows remount the same icons. Share their decoded image and canvas verdict only after inlining styles.
const icons = new Map<string, HTMLImageElement>()
/** Set when this browser treats an SVG image as unreadable: icons are then left out. */
let svgTaints = false

/**
 * Draws an inline SVG as an image. Colours that come from classes are inlined first.
 * Built once per element and rebuilt when the colour, the cache key, the size or the
 * markup changes, so a CSS-animated SVG keeps its first frame instead of rebuilding every call.
 */
function drawSvg(ctx: CanvasRenderingContext2D, svg: SVGSVGElement, color: string, box: Box, onStale: (() => void) | undefined, cacheKey: string) {
  if (svgTaints) return
  const key = `${color}|${cacheKey}|${Math.round(box.w)}x${Math.round(box.h)}|${svg.outerHTML}`
  let entry = svgCache.get(svg)
  if (!entry || entry.key !== key) {
    const clone = svg.cloneNode(true) as SVGSVGElement
    const originals = [svg, ...svg.querySelectorAll('*')]
    const clones = [clone, ...clone.querySelectorAll('*')]
    originals.forEach((original, i) => {
      const style = getComputedStyle(original)
      const target = clones[i] as SVGElement
      target.removeAttribute('class')
      target.style.fill = style.fill
      target.style.stroke = style.stroke
      target.style.animation = 'none'
    })
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('width', String(box.w))
    clone.setAttribute('height', String(box.h))
    clone.style.color = color
    const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`
    let image = icons.get(src)
    if (!image) {
      image = new Image()
      image.src = src
      if (box.w <= 64 && box.h <= 64 && src.length <= 4096) {
        if (icons.size >= 32) icons.delete(icons.keys().next().value!)
        icons.set(src, image)
      }
    }
    entry = { key, image }
    svgCache.set(svg, entry)
  }
  if (!isLoaded(entry.image, onStale)) return
  if (isClean(entry.image)) ctx.drawImage(entry.image, box.x, box.y, box.w, box.h)
  else svgTaints = true
}

// ── Backgrounds: gradients and images ────────────────────────────────────────

type Stop = { color: string; at: number | null; px: boolean }
type Gradient =
  | { kind: 'linear'; repeating: boolean; stops: Stop[]; angle: number; corner: string }
  | { kind: 'radial'; repeating: boolean; stops: Stop[]; circle: boolean; extent: string; size: string[]; at: string }
type BackgroundImage = { kind: 'url'; src: string } | Gradient

function parseStops(args: string[], currentColor: string): Stop[] | null {
  const stops: Stop[] = []
  for (const arg of args) {
    const tokens = splitTop(arg, ' ')
    const positions: string[] = []
    while (tokens.length && /^-?[\d.]+(%|px)$/.test(tokens[tokens.length - 1])) positions.unshift(tokens.pop() as string)
    if (!tokens.length) continue // a colour hint (a position alone) is skipped
    const color = tokens.join(' ').replace(/currentcolor/gi, currentColor)
    if (!positions.length) stops.push({ color, at: null, px: false })
    for (const position of positions) stops.push({ color, at: parseFloat(position), px: position.endsWith('px') })
  }
  return stops.length > 1 ? stops : null
}

/** One layer of a computed `background-image`; null for what is not supported (conic gradients, image-set…). */
function parseImage(text: string, currentColor: string): BackgroundImage | null {
  const url = /^url\((['"]?)(.*)\1\)$/.exec(text)
  if (url) return { kind: 'url', src: url[2] }
  const gradient = /^(repeating-)?(linear|radial)-gradient\(([\s\S]*)\)$/.exec(text)
  if (!gradient) return null
  const repeating = !!gradient[1]
  const args = splitTop(gradient[3], ',')
  // The first argument is the direction or the shape, unless it is already a colour.
  // "in oklab" (the interpolation space) is dropped: canvas always blends in sRGB.
  const first = args[0] ?? ''
  const head = first.replace(/\bin\s+[\w-]+(\s+\w+\s+hue)?/i, '').trim()
  const spaceOnly = head === '' && first !== ''
  if (gradient[2] === 'linear') {
    let angle = Math.PI
    let corner = ''
    let isDirection = spaceOnly
    if (/^to\s/.test(head)) {
      const v = /top/.test(head) ? 't' : /bottom/.test(head) ? 'b' : ''
      const hz = /left/.test(head) ? 'l' : /right/.test(head) ? 'r' : ''
      if (v && hz) corner = v + hz
      else angle = ({ t: 0, r: Math.PI / 2, b: Math.PI, l: Math.PI * 1.5 } as Record<string, number>)[v || hz] ?? Math.PI
      isDirection = true
    } else if (/^-?[\d.]+(deg|grad|rad|turn)$/.test(head)) {
      const n = parseFloat(head)
      angle = head.endsWith('turn') ? n * Math.PI * 2 : head.endsWith('grad') ? (n * Math.PI) / 200 : head.endsWith('rad') ? n : (n * Math.PI) / 180
      isDirection = true
    }
    const stops = parseStops(isDirection ? args.slice(1) : args, currentColor)
    return stops && { kind: 'linear', repeating, stops, angle, corner }
  }
  const isShape = spaceOnly || /^(circle|ellipse|closest-|farthest-|at\s|-?[\d.]+(px|%))/.test(head)
  const [shape = '', at = 'center'] = isShape ? head.split(/\s*\bat\s+/) : []
  const size = shape.match(/-?[\d.]+(px|%)/g) ?? []
  const stops = parseStops(isShape ? args.slice(1) : args, currentColor)
  return (
    stops && {
      kind: 'radial',
      repeating,
      stops,
      circle: /circle/.test(shape) || size.length === 1,
      extent: /(closest|farthest)-(side|corner)/.exec(shape)?.[0] ?? 'farthest-corner',
      size,
      at,
    }
  )
}

const parsed = new Map<string, (BackgroundImage | null)[]>()

function imagesOf(style: CSSStyleDeclaration) {
  const value = style.backgroundImage
  const key = /currentcolor/i.test(value) ? `${value}|${style.color}` : value
  let images = parsed.get(key)
  if (!images) {
    if (parsed.size > 300) parsed.clear()
    images = splitTop(value, ',').map((image) => parseImage(image, style.color))
    parsed.set(key, images)
  }
  return images
}

/** A stop's colour at zero alpha. CSS fades in premultiplied colour, canvas does not, so "transparent" has to keep the hue next to it. */
function clearOf(color: string) {
  const legacy = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(color)
  if (legacy) return `rgba(${legacy[1]}, ${legacy[2]}, ${legacy[3]}, 0)`
  const modern = /^([a-z-]+\([^/)]+?)\s*(\/[^)]*)?\)$/.exec(color)
  return modern ? `${modern[1]} / 0)` : color
}

/**
 * Resolves stop positions along a gradient line `length` px long. Returns the part of
 * the line the stops span (`from`..`to`, as fractions of it) and each stop inside that
 * part (0..1). `reach`: how far along the line the box extends (repeats cover it).
 */
function rampOf(stops: Stop[], length: number, repeating: boolean, reach = 1) {
  const at = stops.map((stop) => (stop.at === null ? null : stop.px ? stop.at / Math.max(length, 1e-6) : stop.at / 100))
  if (at[0] === null) at[0] = 0
  if (at[at.length - 1] === null) at[at.length - 1] = 1
  for (let i = 1; i < at.length; i++) {
    if (at[i] === null) {
      // Stops without a position are spread evenly between their neighbours.
      let j = i
      while (at[j] === null) j++
      const a = at[i - 1] as number
      const b = Math.max(at[j] as number, a)
      for (let k = i; k < j; k++) at[k] = a + ((b - a) * (k - i + 1)) / (j - i + 1)
    }
    at[i] = Math.max(at[i] as number, at[i - 1] as number)
  }
  let list: [number, string][] = []
  stops.forEach((stop, i) => {
    const p = at[i] as number
    const before = stops[i - 1]
    const after = stops[i + 1]
    // A transparent stop becomes its neighbours' colours at zero alpha (see clearOf).
    const fades = !isVisibleColor(stop.color)
    const fromBefore = fades && !!before && isVisibleColor(before.color)
    const toAfter = fades && !!after && isVisibleColor(after.color)
    if (fromBefore) list.push([p, clearOf(before.color)])
    if (toAfter) list.push([p, clearOf(after.color)])
    if (!fromBefore && !toAfter) list.push([p, stop.color])
  })
  let from = list[0][0]
  let to = list[list.length - 1][0]
  const period = to - from
  if (repeating && period > 1e-4) {
    const first = Math.floor(-from / period)
    const count = Math.ceil((reach - from) / period) - first
    if (count > 200) return null
    const one = list
    list = []
    for (let k = first; k < first + count; k++) for (const [p, color] of one) list.push([p + k * period, color])
    from += first * period
    to = from + count * period
  }
  // Stops that all share one position are a hard edge: keep the line a hair long, or canvas paints nothing.
  const span = Math.max(to - from, 0.02 / Math.max(length, 1e-6))
  return { from, to: from + span, stops: list.map(([p, color]): [number, string] => [Math.min(1, Math.max(0, (p - from) / span)), color]) }
}

/** Fills (0, 0, w, h) with a CSS gradient. */
function fillGradient(ctx: CanvasRenderingContext2D, gradient: Gradient, w: number, h: number) {
  if (gradient.kind === 'linear') {
    let angle = gradient.angle
    if (gradient.corner) {
      // "to top right": the line that puts the two neighbouring corners on the 50 % mark.
      const base = Math.atan2(h, w)
      angle = ({ tr: base, br: Math.PI - base, bl: Math.PI + base, tl: -base } as Record<string, number>)[gradient.corner] ?? base
    }
    const sin = Math.sin(angle)
    const cos = Math.cos(angle)
    const length = Math.abs(w * sin) + Math.abs(h * cos)
    const ramp = rampOf(gradient.stops, length, gradient.repeating)
    if (!ramp) return
    // The gradient line runs through the centre of the box.
    const x = (t: number) => w / 2 + sin * length * (t - 0.5)
    const y = (t: number) => h / 2 - cos * length * (t - 0.5)
    const fill = ctx.createLinearGradient(x(ramp.from), y(ramp.from), x(ramp.to), y(ramp.to))
    for (const [p, color] of ramp.stops) fill.addColorStop(p, color)
    ctx.fillStyle = fill
    ctx.fillRect(0, 0, w, h)
    return
  }
  const [cx, cy] = placeOf(gradient.at, w, h)
  const dx = [Math.abs(cx), Math.abs(w - cx)]
  const dy = [Math.abs(cy), Math.abs(h - cy)]
  const pick = gradient.extent.startsWith('closest') ? Math.min : Math.max
  let rx = pick(...dx)
  let ry = pick(...dy)
  if (gradient.size.length) {
    rx = lengthOf(gradient.size[0], w)
    ry = gradient.size[1] ? lengthOf(gradient.size[1], h) : rx
  } else if (gradient.circle) rx = ry = gradient.extent.endsWith('corner') ? Math.hypot(rx, ry) : pick(rx, ry)
  else if (gradient.extent.endsWith('corner')) {
    rx *= Math.SQRT2
    ry *= Math.SQRT2
  }
  if (rx < 0.01 || ry < 0.01) return
  const ramp = rampOf(gradient.stops, rx, gradient.repeating, Math.hypot(Math.max(...dx) / rx, Math.max(...dy) / ry))
  if (!ramp) return
  const inner = Math.max(0, rx * ramp.from)
  const fill = ctx.createRadialGradient(0, 0, inner, 0, 0, Math.max(rx * ramp.to, inner + 1e-3))
  for (const [p, color] of ramp.stops) fill.addColorStop(p, color)
  // An ellipse is a circle squeezed along y.
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(1, ry / rx)
  ctx.fillStyle = fill
  ctx.fillRect(-cx, (-cy * rx) / ry, w, (h * rx) / ry)
  ctx.restore()
}

/**
 * Paints an element's `background-image` layers. `area` is the box they are sized and
 * positioned in, `bounds` the part of it worth painting. The caller has clipped to the box.
 */
function paintBackgrounds(ctx: CanvasRenderingContext2D, style: CSSStyleDeclaration, area: Box, bounds: Box, onStale?: () => void) {
  const images = imagesOf(style)
  const sizes = splitTop(style.backgroundSize, ',')
  const positions = splitTop(style.backgroundPosition, ',')
  const repeats = splitTop(style.backgroundRepeat, ',')
  // The first layer is the top one: paint from the last.
  for (let n = images.length - 1; n >= 0; n--) {
    const image = images[n]
    if (!image) continue
    let source: HTMLImageElement | null = null
    let tw = area.w
    let th = area.h
    if (image.kind === 'url') {
      source = imageCopy(image.src)
      if (!isLoaded(source, onStale) || !isClean(source)) continue
      tw = source.naturalWidth
      th = source.naturalHeight
    }
    // Tile size: gradients have no size of their own and fill the area.
    const size = sizes[n % sizes.length] ?? 'auto'
    if (size === 'cover' || size === 'contain') {
      const k = (size === 'cover' ? Math.max : Math.min)(area.w / tw, area.h / th)
      tw *= k
      th *= k
    } else {
      const [sw = 'auto', sh = 'auto'] = splitTop(size, ' ')
      const ratio = tw / th
      if (sw !== 'auto') tw = lengthOf(sw, area.w)
      if (sh !== 'auto') th = lengthOf(sh, area.h)
      if (source && sw !== 'auto' && sh === 'auto') th = tw / ratio
      if (source && sw === 'auto' && sh !== 'auto') tw = th * ratio
    }
    if (!(tw >= 0.5 && th >= 0.5)) continue
    const [ox, oy] = placeOf(positions[n % positions.length] ?? '0% 0%', area.w - tw, area.h - th)
    const repeat = repeats[n % repeats.length] ?? 'repeat'
    const [repeatX, repeatY = repeatX] = repeat.split(' ')
    const tilesX = repeat !== 'repeat-y' && repeatX !== 'no-repeat'
    const tilesY = repeat !== 'repeat-x' && repeatY !== 'no-repeat'
    // Only the tiles that reach the visible part.
    const x0 = area.x + ox
    const y0 = area.y + oy
    const i0 = tilesX ? Math.floor((bounds.x - x0) / tw) : 0
    const i1 = tilesX ? Math.floor((bounds.x + bounds.w - x0 - 0.01) / tw) : 0
    const j0 = tilesY ? Math.floor((bounds.y - y0) / th) : 0
    const j1 = tilesY ? Math.floor((bounds.y + bounds.h - y0 - 0.01) / th) : 0
    // A very fine pattern blurs to nothing under glass: not worth hundreds of tiles.
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) continue
    try {
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          ctx.save()
          ctx.translate(x0 + i * tw, y0 + j * th)
          if (source) ctx.drawImage(source, 0, 0, tw, th)
          else fillGradient(ctx, image as Gradient, tw, th)
          ctx.restore()
        }
      }
    } catch {
      // A colour this browser's canvas cannot parse: the layer is left out
      // (the gradient is built before anything else is saved, so one restore is owed).
      ctx.restore()
    }
  }
}

// ── Text and backdrop blur ───────────────────────────────────────────────────

/** (t3code) Each text node's words as filled into its lines, and what they were filled for. */
const splits = new WeakMap<Text, { key: string; lines: string[] }>()

/** Draws one text node line by line, where the page laid it out and in its own font. */
function drawText(
  ctx: CanvasRenderingContext2D,
  node: Text,
  style: CSSStyleDeclaration,
  originX: number,
  originY: number,
  lang: string | undefined,
  isVisible: (rect: DOMRect) => boolean,
  range: Range,
) {
  const raw = node.textContent ?? ''
  let text = raw.replace(/\s+/g, ' ').trim()
  if (!text) return
  range.selectNodeContents(node)
  const lines = [...range.getClientRects()].filter((rect) => rect.width > 0.5)
  // No line of it shows: its font is not set up and nothing is measured.
  if (!lines.some(isVisible)) return
  // The page shows the transformed text. Upper and lower case follow the page's
  // language (Turkish i → İ); browsers capitalise without it.
  const transform = style.textTransform
  if (transform === 'uppercase') text = text.toLocaleUpperCase(lang)
  else if (transform === 'lowercase') text = text.toLocaleLowerCase(lang)
  else if (transform === 'capitalize') text = text.replace(/(^|\s)(\S)/g, (_, gap: string, letter: string) => gap + letter.toUpperCase())
  const rtl = style.direction === 'rtl'
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  if ('letterSpacing' in ctx) ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
  ctx.direction = rtl ? 'rtl' : 'ltr'
  ctx.textAlign = 'left'
  ctx.fillStyle = style.color
  ctx.textBaseline = 'alphabetic'
  const metrics = ctx.measureText('Hgİş')
  const ascent = metrics.fontBoundingBoxAscent
  const descent = metrics.fontBoundingBoxDescent
  const space = ctx.measureText(' ').width
  // Fill each line with as many words as fit (a single line takes them all).
  // (t3code) Kept per node while its text, font and line widths stay: a scroll moves the lines,
  // and live glass would otherwise measure a whole paragraph again on every frame.
  const key = `${ctx.font}|${style.letterSpacing}|${lines.map((rect) => Math.round(rect.width * 2)).join(',')}|${text}`
  let split = splits.get(node)
  if (split?.key !== key) {
    const words = text.split(' ')
    let next = 0
    const filled = lines.map((rect, i) => {
      if (i === lines.length - 1) return words.slice(next).join(' ')
      let line = ''
      while (next < words.length) {
        const candidate = line ? `${line} ${words[next]}` : words[next]
        if (line && ctx.measureText(candidate).width > rect.width + 1) break
        line = candidate
        next++
      }
      return line
    })
    split = { key, lines: filled }
    splits.set(node, split)
  }
  const filled = split.lines
  lines.forEach((rect, i) => {
    const line = filled[i]
    if (!line || !isVisible(rect)) return
    // A leading space takes room only after an inline neighbour (not at the start of a
    // block): then the line box is wider than its words, and the text starts further in.
    const lead = i === 0 && !rtl && /^\s/.test(raw) && rect.width - ctx.measureText(line).width > space * 0.5 ? space : 0
    const baseline = rect.top - originY + (rect.height - (ascent + descent)) / 2 + ascent
    ctx.fillText(line, rect.left - originX + lead, baseline)
  })
  return true // (t3code) Only text reaching the picture invalidates its signature.
}

let scratch: HTMLCanvasElement | undefined
let scratchBlurred: HTMLCanvasElement | undefined

/**
 * Blurs a box of the canvas in place (the counterpart of `backdrop-filter: blur()`).
 * Like CSS, only what is inside the box is blurred and its edge pixels repeat outwards,
 * so content next to a frosted bar does not bleed into it.
 */
function blurBackdrop(ctx: CanvasRenderingContext2D, box: Box, radius: Radius, blurPx: number, reuse?: { kept: KeptBlurs; element: Element; key: string }) {
  const matrix = ctx.getTransform()
  const scale = matrix.a
  // (A context may be scaled a hair differently each way: the engine fits a small picture to its canvas.)
  const scaleY = matrix.d
  const left = Math.max(0, Math.floor(box.x * scale + matrix.e))
  const top = Math.max(0, Math.floor(box.y * scaleY + matrix.f))
  const w = Math.min(ctx.canvas.width, Math.ceil((box.x + box.w) * scale + matrix.e)) - left
  const h = Math.min(ctx.canvas.height, Math.ceil((box.y + box.h) * scaleY + matrix.f)) - top
  if (w < 1 || h < 1) return
  // (t3code) The blur made the last time the same things lay beneath the box (see `keepBlurs`).
  const known = reuse?.kept.get(reuse.element)
  let blurred = known && known.key === reuse.key ? known.canvas : undefined
  if (!blurred) {
    const pad = Math.ceil(blurPx * scale * 3)
    const sw = w + 2 * pad
    const sh = h + 2 * pad
    scratch ??= document.createElement('canvas')
    // (t3code) Only reallocate backing storage when dimensions actually change.
    const resizedScratch = scratch.width !== sw || scratch.height !== sh
    if (resizedScratch) {
      scratch.width = sw
      scratch.height = sh
    }
    const copy = scratch.getContext('2d')
    if (!copy) return
    if (!resizedScratch) copy.clearRect(0, 0, sw, sh)
    copy.imageSmoothingEnabled = false
    copy.drawImage(ctx.canvas, left, top, w, h, pad, pad, w, h)
    copy.drawImage(scratch, pad, pad, 1, h, 0, pad, pad, h)
    copy.drawImage(scratch, pad + w - 1, pad, 1, h, pad + w, pad, pad, h)
    copy.drawImage(scratch, 0, pad, w + 2 * pad, 1, 0, 0, w + 2 * pad, pad)
    copy.drawImage(scratch, 0, pad + h - 1, w + 2 * pad, 1, 0, pad + h, w + 2 * pad, pad)
    // (t3code) Blurred on a canvas of its own whether it is kept or not: Chrome blurs a picture
    // drawn straight through a clip a shade differently, and a kept blur must match a fresh one.
    blurred = reuse ? (known?.canvas ?? document.createElement('canvas')) : (scratchBlurred ??= document.createElement('canvas'))
    const resizedBlurred = blurred.width !== w || blurred.height !== h
    if (resizedBlurred) {
      blurred.width = w
      blurred.height = h
    }
    const own = blurred.getContext('2d')
    if (!own) return
    if (!resizedBlurred) {
      own.filter = 'none'
      own.clearRect(0, 0, w, h)
    }
    own.filter = `blur(${blurPx * scale}px)`
    own.drawImage(scratch, -pad, -pad)
    reuse?.kept.set(reuse.element, { key: reuse.key, canvas: blurred })
  }
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(box.x, box.y, box.w, box.h, radius)
  ctx.clip()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.filter = 'none'
  ctx.clearRect(left, top, w, h)
  ctx.drawImage(blurred, left, top)
  ctx.restore()
}

// ── Masks ────────────────────────────────────────────────────────────────────

/**
 * An element's mask when it is one gradient laid over its whole box (`mask-image` with the size,
 * place and repeat it has unless told otherwise): a fade at an edge, a band of a progressive
 * blur. Null for no mask and for every other kind, which is left unseen as before.
 * (t3code) Also one that doesn't repeat, set in px along the width (`<w>px 100%` placed at
 * `<x>px 0px`): the chat backdrop's, wider than the box it is cut down to. `area` is its box.
 */
function maskOf(style: CSSStyleDeclaration, box: Box): { image: Gradient; area: Box } | null {
  const value = style.maskImage || style.webkitMaskImage
  if (!value || value === 'none' || !value.includes('gradient(')) return null
  if (splitTop(value, ',').length !== 1) return null
  const size = style.maskSize || 'auto'
  const place = style.maskPosition || '0% 0%'
  const sized = /^([\d.]+)px 100%$/.exec(size)
  const placed = /^(-?[\d.]+)px (0%|0px)$/.exec(place)
  const plain = (size === 'auto' || size === 'auto auto') && /^(0%|0px) (0%|0px)$/.test(place)
  if (!plain && !(sized && placed && style.maskRepeat === 'no-repeat')) return null
  const area = sized && placed ? { ...box, x: box.x + Number(placed[1]), w: Number(sized[1]) } : box
  // A stop written from the far end stays `calc(100% - 12px)` in the computed value: it is
  // worked out here, along the width for a gradient that runs sideways and the height otherwise.
  const sideways = /gradient\(\s*(to\s+(left|right)\s*,|(90|270|-90)deg)/.test(value)
  const span = sideways ? area.w : area.h
  const text = value.replace(/calc\(\s*(-?[\d.]+)%\s*([+-])\s*([\d.]+)px\s*\)/g, (_, share, sign, px) => `${(span * Number(share)) / 100 + (sign === '-' ? -1 : 1) * Number(px)}px`)
  if (text.includes('calc(')) return null
  const image = parseImage(text, style.color)
  return image && image.kind !== 'url' ? { image, area } : null
}

/** Two canvases for each mask inside another: what was there before the element, and the element. */
const maskScratch: [HTMLCanvasElement, HTMLCanvasElement][] = []
let maskDepth = 0

/**
 * Paints an element through its mask: what `paint` draws shows as much as the mask says, and what
 * was there before it shows through the rest. As on the page, nothing of the element shows
 * outside its box. The two are weighed pixel by pixel (before × (1 − mask) + after × mask), so a
 * backdrop blur under a mask blurs only where its mask lets it.
 */
function paintMasked(ctx: CanvasRenderingContext2D, box: Box, mask: { image: Gradient; area: Box }, paint: () => void) {
  const matrix = ctx.getTransform()
  const left = Math.max(0, Math.floor(box.x * matrix.a + matrix.e))
  const top = Math.max(0, Math.floor(box.y * matrix.d + matrix.f))
  const w = Math.min(ctx.canvas.width, Math.ceil((box.x + box.w) * matrix.a + matrix.e)) - left
  const h = Math.min(ctx.canvas.height, Math.ceil((box.y + box.h) * matrix.d + matrix.f)) - top
  if (w < 1 || h < 1) return
  const pair = (maskScratch[maskDepth] ??= [document.createElement('canvas'), document.createElement('canvas')])
  const contexts = pair.map((canvas) => {
    // (t3code) Avoid reallocating the mask scratch canvas when its pixel size is unchanged.
    const resized = canvas.width !== w || canvas.height !== h
    if (resized) {
      canvas.width = w
      canvas.height = h
    }
    const c = canvas.getContext('2d')
    if (c && !resized) {
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.globalCompositeOperation = 'source-over'
      c.clearRect(0, 0, w, h)
    }
    return c
  })
  const [before, after] = contexts
  if (!before || !after) return void paint()
  before.drawImage(ctx.canvas, left, top, w, h, 0, 0, w, h)
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  maskDepth++
  try {
    paint()
  } finally {
    maskDepth--
    ctx.restore()
  }
  after.drawImage(ctx.canvas, left, top, w, h, 0, 0, w, h)
  try {
    // The mask's own alpha is what counts (`mask-mode: alpha`, as a gradient's is read).
    for (const [side, mode] of [
      [before, 'destination-out'],
      [after, 'destination-in'],
    ] as const) {
      side.globalCompositeOperation = mode
      side.setTransform(matrix.a, 0, 0, matrix.d, matrix.e - left + mask.area.x * matrix.a, matrix.f - top + mask.area.y * matrix.d)
      fillGradient(side, mask.image, mask.area.w, mask.area.h)
      side.setTransform(1, 0, 0, 1, 0, 0)
      side.globalCompositeOperation = 'source-over'
    }
  } catch {
    // A mask this browser's canvas cannot draw: the element stays as it was painted, unmasked.
    return
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.filter = 'none'
  ctx.clearRect(left, top, w, h)
  ctx.drawImage(pair[0], left, top)
  ctx.globalCompositeOperation = 'lighter'
  ctx.drawImage(pair[1], left, top)
  ctx.restore()
}

// ── The walk ─────────────────────────────────────────────────────────────────

/**
 * Where a child paints among its siblings (CSS 2.1 appendix E, per parent):
 * 0 negative z-index, 1 content in the flow, 2 positioned and stacking boxes, 3 positive z-index.
 */
function layerOf(style: CSSStyleDeclaration, inFlexOrGrid: boolean): [layer: number, z: number] {
  const positioned = style.position !== 'static'
  const z = (positioned || inFlexOrGrid) && style.zIndex !== 'auto' ? parseInt(style.zIndex, 10) || 0 : 0
  if (z) return [z < 0 ? 0 : 3, z]
  const stacks =
    positioned ||
    style.opacity !== '1' ||
    style.transform !== 'none' ||
    style.filter !== 'none' ||
    style.isolation === 'isolate' ||
    (style.backdropFilter || 'none') !== 'none'
  return [stacks ? 2 : 1, 0]
}

// (t3code) A solid dialog is the back of the scene, including for its triggers and lenses.
export function captureRoot(host: Element | null, selector = '[data-slot="dialog-popup"], [data-slot="alert-dialog-popup"]') {
  return host?.closest(selector) ?? host?.ownerDocument.body ?? document.body
}

export type DomSnapshotOptions = {
  /** (t3code) Refraction only. Commit what was sampled once the whole walk succeeds. */
  scene?: LiveWatcher | null
  /** (t3code) Rims sample neighbouring colours without mirroring later clear glass back. */
  reflection?: boolean
  /**
   * The viewport point that lands on the context's origin, in CSS px.
   * Pass a `getBoundingClientRect()` result; only `left` and `top` are read.
   */
  origin: { left: number; top: number }
  /** Visit only elements whose box intersects this viewport rectangle. */
  region?: { left: number; top: number; right: number; bottom: number }
  /**
   * Fixed and sticky elements are painted only where they reach this viewport rectangle (default:
   * wherever they reach the region). For a picture taken wider than what is read from it now: what
   * is pinned to the viewport is no part of the page around, and would be left behind by a scroll.
   */
  pinnedIn?: { left: number; top: number; right: number; bottom: number }
  /** Return true to leave an element and everything inside it out. */
  skip?: (element: Element) => boolean
  /**
   * (t3code) The glass the picture is for. What lies over it is left out, so it cannot stay in the
   * picture once it has gone (a dialog, a popup, a toast, a panel dragged over it). A stacking
   * context's z-index takes precedence over document order.
   */
  under?: Element
  /** Called when an image or an SVG that was not ready has loaded: draw again. */
  onStale?: () => void
  /** (t3code) Called when a playing video or a canvas other than glass is drawn: it may change without a DOM change. */
  onDynamic?: () => void
  /** (t3code) A video can enter the capture before its first frame is decoded. */
  onSource?: (source: HTMLCanvasElement | HTMLVideoElement) => void
  /** (t3code) Boxes culled at the boundary of a live capture, for later text edits. */
  outside?: WeakMap<Element, DOMRect> | undefined
  /** (t3code) Rounded ancestors can cut into an otherwise rectangular scroll viewport. */
  viewport?: { element: Element; inset: number }
  /** Any string that changes when icon colours may have changed, such as the theme name. */
  cacheKey?: string
  /**
   * (t3code) Keep what each backdrop blur made (a frosted wallpaper layer's) and use it again while
   * nothing painted beneath the box, nor the box, has changed: the blur is the dearest thing a walk
   * does, and a chat scrolling over the wallpaper changes neither. Only for a canvas cleared before
   * each walk, since what it held before is not part of the check.
   */
  keepBlurs?: boolean
  /**
   * Filled in by the walk, for a caller that wants to know whether its picture survives a scroll:
   * `pinned` gets every fixed or sticky element met, `touched` says one of them reaches the region,
   * and `loose` that something painted may move by itself (an animation, an inline transform, a fixed background).
   */
  found?: { pinned: Element[]; touched: boolean; loose: boolean }
}

/**
 * Paints `root` and everything inside it into `ctx`. The context must already be
 * scaled so that one unit is one CSS px. Boxes that clip their overflow clip their
 * children; fixed and sticky elements are painted last, on top.
 */
/** A computed `clip-path` of the `inset()` or `path()` kind as a canvas path; anything else is not clipped. */
function clipShape(value: string, box: Box): Path2D | null {
  if (!value || value === 'none') return null
  const path = /^path\((?:[a-z-]+\s*,\s*)?["'](.*)["']\)$/s.exec(value)
  if (path) {
    const shape = new Path2D()
    shape.addPath(new Path2D(path[1]), new DOMMatrix().translate(box.x, box.y))
    return shape
  }
  const inset = /^inset\((.*)\)$/s.exec(value)
  if (!inset) return null
  const [sides, round = ''] = inset[1].split(/\s+round\s+/)
  const length = (token: string, of: number) => (token.endsWith('%') ? (parseFloat(token) / 100) * of : parseFloat(token) || 0)
  const t = sides.trim().split(/\s+/)
  const top = length(t[0], box.h)
  const right = length(t[1] ?? t[0], box.w)
  const bottom = length(t[2] ?? t[0], box.h)
  const left = length(t[3] ?? t[1] ?? t[0], box.w)
  const w = Math.max(0, box.w - left - right)
  const h = Math.max(0, box.h - top - bottom)
  const shape = new Path2D()
  shape.roundRect(box.x + left, box.y + top, w, h, Math.min(round ? length(round.trim().split(/\s+/)[0], Math.min(w, h)) : 0, w / 2, h / 2))
  return shape
}

type Point = [x: number, y: number]
const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const
/** The point as far past `p` as `q` is before it. */
const past = (p: Point, q: Point): Point => [2 * p[0] - q[0], 2 * p[1] - q[1]]

/** Screen-reader-only text (a 1 px square) and empty boxes: never painted. */
const isEmpty = (rect: DOMRect) => rect.width <= 0 || rect.height <= 0 || (rect.width <= 1 && rect.height <= 1)
/** (t3code) The z-index a box stacks what it holds at, or null when it starts no stacking context (as `layerOf` reads one). */
const stackZ = (style: CSSStyleDeclaration, inFlexOrGrid: boolean) =>
  style.zIndex !== 'auto' && (style.position !== 'static' || inFlexOrGrid)
    ? parseInt(style.zIndex, 10) || 0
    : style.position === 'fixed' ||
        style.position === 'sticky' ||
        style.opacity !== '1' ||
        style.transform !== 'none' ||
        style.filter !== 'none' ||
        style.isolation === 'isolate' ||
        (style.backdropFilter || 'none') !== 'none'
      ? 0
      : null

/** (t3code) A box whose content shows outside it: nothing clips it, nor hides it from view. */
const spills = (style: CSSStyleDeclaration) => style.overflowX === 'visible' && style.overflowY === 'visible' && style.clipPath === 'none'


type KeptBlurs = WeakMap<Element, { key: string; canvas: HTMLCanvasElement }>
/** (t3code) Kept backdrop blurs, by canvas and box (see `keepBlurs`). */
const blurs = new WeakMap<HTMLCanvasElement, KeptBlurs>()

/**
 * (t3code) What a box paints of its own, as text a kept blur is checked against: every style the
 * walk paints a box from. Null when that is not all it paints: an icon, a canvas, an image, a
 * video, or a background image still loading.
 */
function signatureOf(element: Element, style: CSSStyleDeclaration, box: Box, opacity: number) {
  if (element instanceof SVGSVGElement || element instanceof HTMLCanvasElement || element instanceof HTMLImageElement || element instanceof HTMLVideoElement) return null
  const measured = boxes?.get(element)
  const geometry = [element.localName, box.x, box.y, box.w, box.h, opacity].join('|')
  if (measured?.ink) return geometry + '|' + measured.ink
  const backgrounds = style.backgroundImage
  if (backgrounds !== 'none' && imagesOf(style).some((image) => image?.kind === 'url' && !(imageCopy(image.src).complete && imageCopy(image.src).naturalWidth > 0))) return null
  // (t3code) Only read the sizing, placement and ink of layers the box can paint.
  const border = style.borderWidth
  const mask = style.maskImage || style.webkitMaskImage
  const parts = [style.color, style.backgroundColor, style.backgroundClip, style.borderRadius, style.backdropFilter, style.clipPath, style.overflow, backgrounds, border, mask]
  if (backgrounds !== 'none') parts.push(style.backgroundSize, style.backgroundPosition, style.backgroundRepeat, style.backgroundAttachment)
  if (border !== '0px') parts.push(style.borderStyle, style.borderColor)
  if (mask && mask !== 'none') parts.push(style.maskSize, style.maskPosition, style.maskRepeat)
  const ink = parts.join('|')
  if (measured) measured.ink = ink
  return geometry + '|' + ink
}

let locale: { of: string; is: string | undefined } | undefined
/** The page's language as a locale, worked out once for each value of `lang`. */
function localeOf(lang: string) {
  if (locale?.of === lang) return locale.is
  let is: string | undefined
  try {
    is = Intl.getCanonicalLocales(lang)[0]
  } catch {
    // Not a language tag: the default locale's rules apply.
  }
  locale = { of: lang, is }
  return is
}

// (t3code) The lazy controls renderer notifies consumers when it replaces these pixels.
export const glassControlCanvases = new WeakSet<HTMLCanvasElement>()

// (t3code) Multiple readers often cross the same ordinary DOM in one synchronous
// paint pass. Glass can move its own subtree during that pass, so measure it afresh.
type MeasuredBox = {
  style: CSSStyleDeclaration
  rect: DOMRect
  position: string
  layer?: ReturnType<typeof layerOf>
  ink?: string
}
let boxes: Map<Element, MeasuredBox> | undefined
export function withGlassMeasurements(paint: () => void) {
  boxes = new Map()
  try {
    paint()
  } finally {
    boxes = undefined
  }
}

export function drawDom(ctx: CanvasRenderingContext2D, root: Element, options: DomSnapshotOptions) {
  const { origin, region, pinnedIn, skip, under, onStale, onDynamic, cacheKey = document.documentElement.className, found, keepBlurs } = options
  const capture = options.scene?.begin(root, region)
  const outside = capture?.outside ?? options.outside
  const originX = origin.left
  const originY = origin.top
  // (t3code) All the walk has painted so far, as text, for a kept blur to be checked against (see
  // `keepBlurs`): each box's signature, with what it holds in brackets after it, so that what clips
  // or masks a box is part of the text. Null once something is painted the text does not describe.
  let kept: KeptBlurs | undefined
  let beneath: string | null = null
  if (keepBlurs) {
    kept = blurs.get(ctx.canvas) ?? blurs.set(ctx.canvas, new WeakMap()).get(ctx.canvas)
    const m = ctx.getTransform()
    beneath = [ctx.canvas.width, ctx.canvas.height, m.a, m.b, m.c, m.d, m.e, m.f, originX, originY, region?.left, region?.top, region?.right, region?.bottom, innerWidth, innerHeight, cacheKey].join('|')
  }
  const deferred: { element: Element; opacity: number }[] = []
  // (t3code) Where the walk branches off `under`'s ancestors, a box is stacked against the z-index of the
  // outermost stacking context `under` lies in below that ancestor (`path`). A positioned or in-flow box
  // kept there passes that z-index to what it holds (`branch`); a stacking context kept there holds only
  // what lies under the glass.
  const path = new Map<Element, number>()
  const branch = new Map<Element, number>()
  const follows = (el: Element) => !!under && !!(under.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
  const underRect = under?.getBoundingClientRect()
  const overlaps = (a: DOMRect, b: DOMRect) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom
  for (let el = under, z = 0; el && el !== root; el = el.parentElement) {
    const own = el.parentElement && stackZ(getComputedStyle(el), /flex|grid/.test(getComputedStyle(el.parentElement).display))
    if (own != null) z = own
    if (el.parentElement) path.set(el.parentElement, z)
  }
  const intersects = (rect: DOMRect) =>
    !region || (rect.right > region.left && rect.left < region.right && rect.bottom > region.top && rect.top < region.bottom)
  const lang = localeOf(document.documentElement.lang)
  const range = document.createRange()

  const walk = (element: Element, parentOpacity: number, isDeferred = false, style = getComputedStyle(element), measured?: DOMRect) => {
    // (t3code) A morphing popup is skipped from outside, but its own controls
    // need the surface canvas painted underneath them.
    if (skip?.(element) && !(path.has(element) && element.matches('[data-glass-popup][data-glass-skip]'))) return
    // (t3code) An Electron <webview> shows a page from another process that cannot be read. Its own
    // background (bg-white) is only seen before that page paints: drawn here, it whitened the glass.
    if (element.localName === 'webview') return
    // (Each of these is read once: a computed value is worked out again on every read.)
    const display = style.display
    // (t3code) A hidden or boxless row can acquire a box and push its siblings
    // into the picture. Record it before any of the no-paint exits below.
    if (measured || display === 'contents' || display === 'none') capture?.seen.set(element, measured)
    if (display === 'none' || style.visibility === 'hidden') return
    const opacity = parentOpacity * Number(style.opacity)
    if (opacity < 0.01) return
    const position = isDeferred || element === root ? '' : style.position
    const isPinned = position === 'fixed' || position === 'sticky'
    if (isPinned) {
      found?.pinned.push(element)
      // (t3code) Below the content (a negative z-index, a page's wallpaper): painted where the walk
      // orders it, under the content, not over it with the pinned elements that come last.
      if (!(Number.parseInt(style.zIndex, 10) < 0)) {
        deferred.push({ element, opacity: parentOpacity })
        return
      }
    }
    const drawChildren = () => {
      const inFlexOrGrid = /flex|grid/.test(display)
      const children: { node: ChildNode; childStyle: CSSStyleDeclaration | null; layer: number; z: number; rect?: DOMRect }[] = []
      // What `content-visibility: hidden` or a closed <details> keeps out of sight still has its boxes:
      // none of it is painted (of a closed <details>, only its summary shows).
      if (style.contentVisibility === 'hidden') return
      const summary = element instanceof HTMLDetailsElement && !element.open ? element.querySelector(':scope > summary') : undefined
      for (const node of element.childNodes) {
        if (summary !== undefined && node !== summary) continue
        if (!(node instanceof Element)) {
          children.push({ node, childStyle: null, layer: 1, z: 0 })
          continue
        }
        let cached = boxes?.get(node)
        const childStyle = cached?.style ?? getComputedStyle(node)
        // Most siblings on the way down to the region lie outside it, and nothing of such a box is
        // painted (see `walk`): it is left out here, before its place among its siblings is worked
        // out, which takes most of what is read of an element. Kept whatever its box: an element
        // pinned to the viewport (it is met again at the end, and reported in `found`) and one
        // without a box of its own (`display: contents`).
        let rect: DOMRect | undefined
        const position = cached?.position ?? childStyle.position
        if (cached || (position !== 'fixed' && position !== 'sticky' && childStyle.display !== 'contents')) {
          rect = cached?.rect ?? node.getBoundingClientRect()
          if (!cached && boxes && !node.closest('[data-glass-host], [data-glass-popup], [data-glass-anchor]')) {
            cached = { style: childStyle, rect, position }
            boxes.set(node, cached)
          }
          // (t3code) An empty box that lets its content spill out is kept: a portal's container
          // (Base UI's, empty) holds every menu, popover and dialog, all pinned or positioned.
          if (isEmpty(rect) ? !spills(childStyle) : !intersects(rect)) {
            outside?.set(node, rect)
            if (capture && position === 'absolute') (capture.absolute ??= new WeakSet()).add(node) // (t3code)
            continue
          }
        }
        const [layer, z] = cached ? (cached.layer ??= layerOf(childStyle, inFlexOrGrid)) : layerOf(childStyle, inFlexOrGrid)
        // (t3code) Tinted glass reads nothing of the page, so clear glass beside it (not under it) can
        // show it on both sides without the two feeding back.
        if (under && !(node.hasAttribute('data-glass-tinted') && rect && underRect && !overlaps(rect, underRect))) {
          // (t3code) Preserve the one-way mirror order. A later clear neighbour can
          // refract this rim, so reflecting it back would start another fade.
          if (options.reflection && node.hasAttribute('data-glass-host') && follows(node)) continue
          const against = path.get(element) ?? branch.get(element)
          if (against !== undefined && node !== under && !path.has(node)) {
            const own = stackZ(childStyle, inFlexOrGrid)
            // (t3code) Glass in a lower stacking context may mount later. At equal
            // depth only the later surface reads the earlier one, never both ways.
            if (own === null && position === 'static' && !node.hasAttribute('data-glass-host')) branch.set(node, against)
            else {
              if ((own ?? 0) > against || ((own ?? 0) === against && follows(node))) continue
              if (own === null) branch.set(node, against)
            }
          }
        }
        children.push({ node, childStyle, layer, z, rect })
      }
      // The sort is stable: within a layer, document order.
      children.sort((a, b) => a.layer - b.layer || a.z - b.z)
      for (const { node, childStyle, rect } of children) {
        if (childStyle) walk(node as Element, opacity, false, childStyle, rect)
        else if (node.nodeType === Node.TEXT_NODE) {
          ctx.globalAlpha = opacity
          if (drawText(ctx, node as Text, style, originX, originY, lang, intersects, range)) beneath = null // (t3code)
        }
      }
    }
    if (display === 'contents') {
      drawChildren()
      return
    }
    // (Nothing on the page moves during a walk: a box measured among its siblings is still right.)
    const rect = measured ?? element.getBoundingClientRect()
    // Screen-reader-only text (a 1 px square) and empty boxes are not painted, a hairline is;
    // nothing outside the region is visited. (t3code) What spills out of an empty box is.
    if (isEmpty(rect)) {
      if (spills(style)) drawChildren()
      return
    }
    if (!intersects(rect)) return
    if (!measured) capture?.seen.set(element, rect) // (t3code)
    if (found) {
      // (t3code) Negative-z fixed elements (wallpaper) paint inline rather than deferred, so count them
      // as touched pinned elements; otherwise `page.painted` stays empty and breaks `holds`/`rides`.
      if (isDeferred || isPinned) found.touched = true
      else if (!found.loose) {
        // A transform from a stylesheet stays put (a centred box); one written inline is a script's, and may follow the scroll.
        const inline = (element as HTMLElement).style as CSSStyleDeclaration | undefined
        found.loose =
          style.animationName !== 'none' ||
          (style.backgroundImage !== 'none' && style.backgroundAttachment.includes('fixed')) ||
          (!!inline && !!(inline.transform || inline.translate || inline.rotate || inline.scale))
      }
    }
    const box: Box = { x: rect.left - originX, y: rect.top - originY, w: rect.width, h: rect.height }
    // A `clip-path` (inset or path) cuts the box and everything inside it, as on screen.
    const shape = clipShape(style.clipPath, box)
    if (shape) {
      ctx.save()
      ctx.clip(shape)
    }
    try {
      // A mask that is one gradient weighs the element against what is under it.
      const mask = maskOf(style, box)
      // (t3code) What this box's backdrop blur is checked against (see `keepBlurs`).
      const before = beneath
      const own = beneath === null ? null : signatureOf(element, style, box, opacity)
      const blurKey = own === null ? null : `${beneath}#${own}`
      const open = blurKey === null ? null : `${blurKey}(`
      beneath = open
      if (mask) paintMasked(ctx, box, mask, () => paintBox(element, style, rect, box, opacity, drawChildren, blurKey))
      else paintBox(element, style, rect, box, opacity, drawChildren, blurKey)
      if (beneath !== null) {
        // (t3code) A spacer can move every time the stream grows. Its clip only
        // matters if something inside painted. A mask also rewrites the backdrop.
        if (beneath === open && !mask && style.backgroundImage === 'none' && !isVisibleColor(style.backgroundColor) &&
            style.borderWidth === '0px' && style.backdropFilter === 'none') beneath = before
        else beneath += ')'
      }
    } finally {
      if (shape) ctx.restore()
    }
  }
  const paintBox = (element: Element, style: CSSStyleDeclaration, rect: DOMRect, box: Box, opacity: number, drawChildren: () => void, blurKey: string | null) => {
    // The corners are read when something is first drawn to them: most boxes on the way down to
    // the region have no fill, no border and nothing to cut, and their corners were read for nothing.
    let corners: Radius | undefined
    const rounded = () => (corners ??= radiusOf(style, rect.width, rect.height))
    // Frosted veil (backdrop-filter: blur): blur what is already painted beneath it first,
    // otherwise text behind a translucent veil shows up sharp in the glass.
    const backdropBlur = /blur\(([\d.]+)px\)/.exec(style.backdropFilter)
    if (backdropBlur) blurBackdrop(ctx, box, rounded(), Number(backdropBlur[1]), blurKey === null ? undefined : { kept, element, key: blurKey }) // (t3code)
    ctx.globalAlpha = opacity
    // `background-clip: text` paints the background inside the letters only: no box.
    const hasBox = style.backgroundClip !== 'text'
    const fill = hasBox ? style.backgroundColor : ''
    if (hasBox && isVisibleColor(fill)) {
      ctx.beginPath()
      ctx.roundRect(box.x, box.y, box.w, box.h, rounded())
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (hasBox && style.backgroundImage !== 'none') {
      // The part of the box inside the region: only the tiles that reach it are painted.
      const bounds = { ...box }
      if (region) {
        bounds.x = Math.max(box.x, region.left - originX)
        bounds.y = Math.max(box.y, region.top - originY)
        bounds.w = Math.min(box.x + box.w, region.right - originX) - bounds.x
        bounds.h = Math.min(box.y + box.h, region.bottom - originY) - bounds.y
      }
      // A fixed background is laid out in the viewport, whatever the element's box.
      const area: Box = style.backgroundAttachment.includes('fixed') ? { x: -originX, y: -originY, w: innerWidth, h: innerHeight } : box
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(box.x, box.y, box.w, box.h, rounded())
      ctx.clip()
      paintBackgrounds(ctx, style, area, bounds, onStale)
      ctx.restore()
    }
    // Each side has its own width, style and colour: a divider is a box with one side.
    // (Most boxes have no border: one read of the four widths together says so.)
    if (style.borderWidth !== '0px') {
      const sides = SIDES.map((side) => ({ width: parseFloat(style[`border${side}Width`]) || 0, line: style[`border${side}Style`], color: style[`border${side}Color`] }))
      const [top, right, bottom, left] = sides.map((side) => side.width)
      const even = sides.every((side) => side.width === top && side.line === sides[0].line && side.color === sides[0].color)
      // The corners of the box and of what its border surrounds, clockwise from the top left.
      const outer: Point[] = [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]]
      const inner: Point[] = [[box.x + left, box.y + top], [box.x + box.w - right, box.y + top], [box.x + box.w - right, box.y + box.h - bottom], [box.x + left, box.y + box.h - bottom]]
      sides.forEach(({ width, line, color }, i) => {
        // Sides that are all alike are one outline, drawn once.
        if (!(width > 0) || line === 'none' || !isVisibleColor(color) || (even && i > 0)) return
        ctx.save()
        ctx.beginPath()
        if (even) ctx.roundRect(box.x + width / 2, box.y + width / 2, box.w - width, box.h - width, insetRadius(rounded(), width / 2))
        else {
          // A side of its own is a line down the middle of its band, longer than the band, cut where
          // the band ends: on a mitre where it meets a neighbour, square where it has none. The cut is
          // the band stretched to three times its depth, so that it takes nothing off the line's long edges.
          const [a, b, c, d] = [outer[i], outer[(i + 1) % 4], inner[(i + 1) % 4], inner[i]]
          if (isRounded(rounded())) {
            ctx.roundRect(box.x, box.y, box.w, box.h, rounded())
            ctx.clip()
            ctx.beginPath()
          }
          for (const [x, y] of [past(a, d), past(b, c), past(c, b), past(d, a)]) ctx.lineTo(x, y)
          ctx.clip()
          ctx.beginPath()
          const from: Point = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2]
          const to: Point = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]
          ctx.moveTo(...past(from, to))
          ctx.lineTo(...past(to, from))
        }
        ctx.lineWidth = width
        ctx.strokeStyle = color
        ctx.setLineDash(line === 'dashed' ? [4, 3] : [])
        ctx.stroke()
        ctx.restore()
      })
    }
    if (element instanceof SVGSVGElement) {
      drawSvg(ctx, element, style.color, box, onStale, cacheKey)
      return
    }
    if (element instanceof HTMLCanvasElement) {
      if (element.width && element.height && isClean(element)) {
        const glass = isGlassCanvas(element)
        if (glass && capture && under && element.parentElement?.contains(under)) capture.nested = true
        if (!glass && !glassControlCanvases.has(element)) {
          if (capture) capture.dynamic = true
          onDynamic?.()
        }
        ctx.drawImage(element, box.x, box.y, box.w, box.h)
        capture?.sources.add(element)
        options.onSource?.(element)
      }
      return
    }
    if (element instanceof HTMLImageElement) {
      const src = element.currentSrc || element.src
      if (!src) return
      // The element itself when the canvas stays readable, otherwise our own CORS copy.
      const image = element.complete && element.naturalWidth && isClean(element, src) ? element : imageCopy(src)
      if (isLoaded(image, onStale) && isClean(image, src)) drawFitted(ctx, image, image.naturalWidth, image.naturalHeight, box, rounded(), style)
      return
    }
    if (element instanceof HTMLVideoElement) {
      capture?.sources.add(element)
      options.onSource?.(element) // (t3code)
      // The current frame; `live` glass follows the playback.
      if (element.readyState >= 2 && element.videoWidth && isClean(element, element.currentSrc)) {
        if (!element.paused && !element.ended) {
          if (capture) capture.dynamic = true
          onDynamic?.()
        }
        drawFitted(ctx, element, element.videoWidth, element.videoHeight, box, rounded(), style)
      }
      return
    }
    const clips = element !== root && style.overflow !== 'visible' && element !== document.body && element !== document.documentElement
    if (clips) {
      ctx.save()
      ctx.beginPath()
      const radius = rounded()
      const viewport = options.viewport
      if (viewport && isRounded(radius) && element.contains(viewport.element)) {
        const inset = typeof radius === 'number' ? radius : Math.max(...radius.map((corner) => Math.max(corner.x, corner.y)))
        viewport.inset = Math.max(viewport.inset, inset)
      }
      ctx.roundRect(box.x, box.y, box.w, box.h, radius)
      ctx.clip()
    }
    drawChildren()
    if (clips) ctx.restore()
  }
  walk(root, 1)
  for (let i = 0; i < deferred.length; i++) {
    if (pinnedIn) {
      const rect = deferred[i].element.getBoundingClientRect()
      if (!(rect.right > pinnedIn.left && rect.left < pinnedIn.right && rect.bottom > pinnedIn.top && rect.top < pinnedIn.bottom)) continue
    }
    walk(deferred[i].element, deferred[i].opacity, true)
  }
  ctx.globalAlpha = 1
  if (capture) options.scene!.commit(capture)
  return beneath // (t3code) Complete picture signature, or null if any source fell outside it.
}

/**
 * Paints what surrounds a box of the viewport, `reach` px past it on every side, with the box's
 * top-left on the context's origin: what a glass rim mirrors (`GlassLens.reflection`).
 */
export function drawAround(
  ctx: CanvasRenderingContext2D,
  root: Element,
  box: { left: number; top: number; width: number; height: number },
  reach: number,
  options: Pick<DomSnapshotOptions, 'skip' | 'under' | 'onStale' | 'keepBlurs'>, // (t3code) under, keepBlurs
) {
  drawDom(ctx, root, {
    ...options,
    reflection: true,
    origin: box,
    region: { left: box.left - reach, top: box.top - reach, right: box.left + box.width + reach, bottom: box.top + box.height + reach },
  })
}
