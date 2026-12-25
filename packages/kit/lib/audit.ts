// Runs in the page: what is on screen, measured against WCAG. Text needs 4.5:1 (3:1 when large), the edge of a field
// 3:1. It must be self-contained, since Playwright sends its source to the browser.
export function faint(ignore: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const paint = canvas.getContext('2d', { willReadFrequently: true })!
  // Painting a colour and reading it back turns any notation (oklch, color-mix) into numbers.
  const rgba = (css: string) => {
    paint.clearRect(0, 0, 1, 1)
    paint.fillStyle = css
    paint.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data
    return [r!, g!, b!, a! / 255]
  }
  const over = (top: number[], under: number[]) =>
    under.map((u, i) => top[i]! * top[3]! + u * (1 - top[3]!))
  const behind = (from: Element | null) => {
    const layers: number[][] = []
    for (let e = from; e; e = e.parentElement) {
      const colour = rgba(getComputedStyle(e).backgroundColor)
      if (colour[3]! > 0) layers.push(colour)
      if (colour[3]! >= 1) break
    }
    // With nothing painted, the browser's own canvas shows: dark in a dark colour scheme.
    const scheme = getComputedStyle(document.documentElement).colorScheme
    const night = scheme.includes('dark') && matchMedia('(prefers-color-scheme: dark)').matches
    return layers.reduceRight(
      (under, top) => over(top, under),
      night ? [18, 18, 18] : [255, 255, 255],
    )
  }
  const light = (colour: number[]) => {
    const [r, g, b] = colour.map((v) => {
      const s = v / 255
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }
  const ratio = (a: number[], b: number[]) => {
    const [high, low] = [light(a), light(b)].toSorted((x, y) => y - x)
    return (high! + 0.05) / (low! + 0.05)
  }

  const out = new Set<string>()
  for (const el of document.querySelectorAll<HTMLElement>('body *')) {
    const box = el.getBoundingClientRect()
    const seen = el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    // Disabled controls are exempt in WCAG.
    if (!box.width || !box.height || !seen || el.closest(ignore)) continue
    const style = getComputedStyle(el)
    const text = [...el.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent!.trim())
      .join('')
    if (text) {
      const back = behind(el)
      const found = ratio(over(rgba(style.color), back), back)
      const size = parseFloat(style.fontSize)
      const large = size >= 24 || (size >= 18.6 && Number(style.fontWeight) >= 700)
      if (found < (large ? 3 : 4.5)) {
        out.add(
          `text ${found.toFixed(2)} "${text.slice(0, 40)}" ${el.tagName.toLowerCase()}.${el.classList[0] ?? ''}`,
        )
      }
    }
    if (
      el.matches(
        'input:not([type=checkbox], [type=radio], [type=file], [type=range], [type=hidden]), textarea',
      )
    ) {
      // The edge is a border, or a 1 px ring drawn as a shadow.
      const ring = /((?:rgba?|oklch|oklab|color)\([^)]*\)) 0px 0px 0px 1px/.exec(
        style.boxShadow,
      )?.[1]
      const edge = ring ?? (parseFloat(style.borderTopWidth) ? style.borderTopColor : undefined)
      const around = behind(el.parentElement)
      const found = edge ? ratio(over(rgba(edge), around), around) : 1
      if (found < 3) {
        const field = el as HTMLInputElement
        const name = el.getAttribute('aria-label') || field.placeholder || field.name || el.id
        out.add(`field edge ${found.toFixed(2)} ${name}`)
      }
    }
  }
  return [...out]
}
