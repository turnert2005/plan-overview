// The trend chart drawn again at the width its box has, so it fills the page and its words keep their
// size, and again each time that width changes. Gives the watch, to stop when the page is drawn anew,
// or null where there is no box or the browser cannot watch one.

export function fitChart(box: Element | null, draw: (width: number) => string): ResizeObserver | null {
  if (!(box instanceof HTMLElement) || typeof ResizeObserver === "undefined") return null
  let drawn = 0
  const watch = new ResizeObserver(() => {
    const width = box.clientWidth
    if (width === 0 || width === drawn) return
    drawn = width
    box.innerHTML = draw(width)
  })
  watch.observe(box)
  return watch
}
