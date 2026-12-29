// A 640 x 360 pt scene as a function of t: a still box, a ball that leaves the frame, a counter.
// t=<0..1> draws one frame; frames=<n> draws all n as pages. fix=none|guard|floating picks how the canvas size is held.
#import "@preview/cetz:0.5.3"
#let input(name, default) = sys.inputs.at(name, default: default)
#let fix = input("fix", "floating")
#set page(width: 640pt, height: 360pt, margin: 0pt, fill: white)
#set text(font: "JetBrains Mono", weight: "bold", size: 40pt, fill: rgb("#1d2a24"))

#let frame(t) = cetz.canvas(length: 20pt, {
  import cetz.draw: *
  if fix != "none" { hide(rect((0, 0), (32, 18)), bounds: true) }
  let scene = {
    rect((12, 6), (20, 12), stroke: 3pt + rgb("#1d2a01"))
    let a = t * 360deg
    circle((16 + 10 * calc.cos(a), 9 + 10 * calc.sin(a)), radius: 1, stroke: none, fill: rgb("#d94801"))
    content((16, 9), str(calc.round(t * 100) / 10), anchor: "mid")
  }
  if fix == "floating" { floating(scene) } else { scene }
})

#let n = int(input("frames", "0"))
#if n == 0 { frame(float(input("t", "0"))) } else { range(n).map(i => frame(i / n)).join(pagebreak()) }
