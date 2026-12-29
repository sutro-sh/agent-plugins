// Only forward a click, in fractions of the image. No image bytes, labels,
// hover stream or chat content cross the surface module boundary.
export default function Annotate({ width, height, aspect }, surface) {
  const { Box } = surface.elements
  surface.onPointer(event => {
    if (event.type !== "down" || event.button !== "left" || event.ctrl) return
    const x = (event.fine?.x ?? event.x + 0.5) / surface.columns
    const y = (event.fine?.y ?? event.y + 0.5) / surface.rows
    // Desktop centers the image inside its grid. Ignore the letterbox.
    const w = Math.min(width, height / aspect), h = w * aspect
    const u = (x - 0.5) * width / w + 0.5
    const v = (y - 0.5) * height / h + 0.5
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) surface.post({ x:u, y:v })
  })
  return Box({width:"100%", height:"100%", children:[]})
}
