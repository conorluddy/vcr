// Small cases on a page that takes the size of its canvas: --input case=<name>
#import "@preview/cetz:0.5.3"
#set page(width: auto, height: auto, margin: 0pt, fill: white)
#let case = sys.inputs.case
#let square = cetz.draw.rect((0, 0), (1, 1), stroke: 4pt + rgb("#1d2a01"))
#if case == "unit" { cetz.canvas(square) }
#if case == "stroke" { cetz.canvas(length: 20pt, square) }
#if case == "stroke-padded" { cetz.canvas(length: 20pt, padding: .1, square) }
#if case == "empty" { cetz.canvas(length: 20pt, { if false { square } }) }
#if case == "tree-root" {
  cetz.canvas(length: 20pt, {
    import cetz.draw: *
    hide(rect((0, 0), (8, 6)), bounds: true)
    translate((4, 5))
    cetz.tree.tree(([], ([], [], []), [], ([], [])), anchor: "0",
      draw-node: n => circle((0, 0), radius: .3, stroke: rgb("#1d2a01")))
  })
}
