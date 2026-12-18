/**
 * Arrowheads in the house style (see public/css/_sass/_diagrams.scss).
 *
 * The arrowhead's tip sits past the end of its line, so the line stops
 * inside the arrowhead. A line drawn all the way to the tip pokes out of it:
 * the arrowhead narrows to a point, but the line's end is as wide as the
 * line.
 *
 * The arrowhead scales with the line's stroke width, at half a stroke width
 * per marker unit. `REF_X` puts the line's end 2 units back from the tip,
 * where the arrowhead is 2 units wide, which is a whole stroke width. So the
 * line's end is exactly covered, and the tip is one stroke width past it.
 */

const REF_X = 8

/** A marker drawing an arrowhead, coloured by `attrs`, e.g. a class. */
export function marker(id: string, attrs = ''): string {
  return [
    `    <marker id="${id}"${attrs ? ' ' + attrs : ''} viewBox="0 0 10 10" refX="${REF_X}" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">`,
    '      <path class="d-arrowhead" d="M0,0 L10,5 L0,10 z" fill="currentColor"/>',
    '    </marker>',
  ].join('\n')
}

export type Point = { x: number; y: number }

/**
 * Where to end a line from `from`, for its arrowhead's tip to land on `tip`.
 */
export function lineEnd(from: Point, tip: Point, strokeWidth: number): Point {
  const length = Math.hypot(tip.x - from.x, tip.y - from.y)
  const back = ((10 - REF_X) * strokeWidth) / 2 / length
  return { x: tip.x - (tip.x - from.x) * back, y: tip.y - (tip.y - from.y) * back }
}
