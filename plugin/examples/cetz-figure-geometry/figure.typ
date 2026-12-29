// One 640 x 360 pt figure, 1 unit = 20 pt. Every measured element has its own colour, which is how check.py finds it.
// `--input wrong=<name>` plants one mistake, to prove that the checks can fail.
#import "@preview/cetz:0.5.3"
#set page(width: 640pt, height: 360pt, margin: 0pt, fill: white)
#set text(font: "JetBrains Mono", weight: "bold", size: 20pt)
#let wrong = sys.inputs.at("wrong", default: "")
#let dark(n) = rgb("#1d2a" + n)
#let hot(n) = rgb("#d948" + n)
#let ink(n) = 1.5pt + dark(n)

#cetz.canvas(
  length: if wrong == "unit" { 20.2pt } else { 20pt },
  y: if wrong == "y-down" { -1.0 } else { 1.0 },
  {
    import cetz.draw: *
    hide(rect((0, 0), (32, 18)), bounds: true)
    let dot(p, n) = circle(p, radius: .12, fill: hot(n), stroke: none)
    let label(p, s) = content(p, text(size: 7pt, fill: rgb("#667085"), s), anchor: "base-west")

    label((1, 9.2), "coordinates, anchors")
    rect((1, 12), (5, 16), stroke: ink("01"), name: "box")
    line((1, 10.2), (5, 11.2), stroke: ink("02"))
    dot("box.north-east", "01")
    dot("box.south", "02")
    dot("box.center", "03")
    dot((rel: (1, 1), to: "box.north-east"), "04")
    dot((name: "box", anchor: 30deg), "05")
    dot((rel: (60deg, 1.5), to: "box.center"), "06")

    label((8.5, 9.2), "line and circle")
    circle((11, 13), radius: if wrong == "radius" { 2.52 } else { 2.5 }, stroke: ink("03"), name: "k")
    line((7.5, 11), (14.5, 15), stroke: ink("04"), name: "l")
    intersections("i", "l", "k")
    for-each-anchor("i", n => dot("i." + n, "07"))

    label((16, 9.2), "two circles")
    circle((18, 13), radius: 2.5, stroke: ink("05"), name: "p")
    circle((21, 14), radius: 2, stroke: ink("06"), name: "q")
    intersections("j", "p", "q", samples: 200)
    for-each-anchor("j", n => dot("j." + n, "08"))
    intersections("coarse", "p", "q")
    for-each-anchor("coarse", n => circle("coarse." + n, radius: .3, stroke: .5pt + hot("09")))

    label((24.5, 9.2), "bezier, arc")
    bezier((24.5, 11), (30.5, 11), (25, 17), (29, 9), stroke: ink("07"), name: "bz")
    dot("bz.50%", "0a")
    arc((28, 15), start: 20deg, stop: 200deg, radius: (2, 1.5), stroke: ink("08"), name: "arc")
    dot("arc.origin", "0b")
    dot("arc.arc-end", "0c")

    label((1, .5), "transform order")
    let order(..steps) = steps.pos().map(s => ("t": translate((3, 2)), "r": rotate(30deg), "s": scale(x: 2, y: 1)).at(s)).join()
    let bar(n) = line((0, 0), (1, 1), stroke: ink(n))
    group({ if wrong == "order" { order("r", "t", "s") } else { order("t", "r", "s") }; bar("09") })
    group({ order("s", "r", "t"); bar("0a") })
    group({ translate((1.5, 5.4)); scale(3); bar("0b"); content((1, .33), text(fill: dark("0c"))[H]) })

    label((8, .5), "marks")
    let head = (end: ">", scale: 2, anchor: if wrong == "tip" { "base" } else { "tip" })
    line((8, 7.4), (12, 7.4), stroke: 1.5pt + hot("0d"), mark: head)
    line((8, 5.8), (12, 5.8), stroke: 1.5pt + hot("0e"), mark: (..head, end: "stealth", fill: hot("0e")))
    line((8, 4.2), (12, 4.2), stroke: 4pt + hot("0f"), mark: (..head, end: "straight"))
    line((10, 2.4), (10.2, 2.4), stroke: 1.5pt + hot("10"), mark: (end: ">", scale: 2))

    label((14, .5), "tree")
    group({
      translate((14, 7.4))
      set-style(stroke: ink("0d"))
      cetz.tree.tree(([], ([], [], []), [], ([], [])), grow: 1.8, spread: 1,
        draw-node: n => circle((0, 0), radius: .3, stroke: ink("0e")))
    })

    label((20, .5), "ortho")
    let axis(end, n) = line((0, 0, 0), end, stroke: ink(n))
    group({
      translate((22, 5.5))
      ortho({ axis((2, 0, 0), "11"); axis((0, 2, 0), "12"); axis((0, 0, 2), "13") })
    })
    group({
      translate((22, 2.5))
      ortho(x: 25deg, y: if wrong == "ortho" { 41deg } else { 40deg }, z: 15deg, { axis((1.5, 0, 0), "14"); axis((0, 1.5, 0), "15"); axis((0, 0, 1.5), "16") })
      // The same direction turned by rotate(y:), to compare the sense of the two.
      group({ rotate(y: 40deg); axis((0, 0, 1.5), "17") })
      ortho(x: 0deg, y: 40deg, axis((0, 0, 1.5), "18"))
    })

    label((26, .5), "text on its anchor")
    let word(p, s, n, a) = { dot(p, "20"); content(p, text(fill: dark(n), s), anchor: a) }
    word((27, 7), "H", "20", if wrong == "anchor" { "mid" } else { "south" })
    word((29, 7), "H", "21", "north")
    word((31, 7), "H", "22", "center")
    word((27, 5), "10", "23", "center")
    word((30, 5), "1,0", "24", "center")
    word((27, 2.5), "10", "25", "mid")
    word((30, 2.5), "1,0", "26", "mid")
  },
)
