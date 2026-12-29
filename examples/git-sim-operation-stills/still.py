"""Turn one git-sim SVG into a before still or an after still.

git-sim's SVG holds both states at once for its own viewer: elements tagged
data-phase="after" appear, "removed" ones go, data-dx/data-dy say how far a
label was moved back from where it is drawn, data-before-fill is the old colour.
Usage: still.py before|after in.svg out.svg
"""
import sys
import xml.etree.ElementTree as ET

SVG = "http://www.w3.org/2000/svg"


def make_still(source, state):
    ET.register_namespace("", SVG)
    root = ET.fromstring(source)
    for element in list(root):
        phase = element.get("data-phase")
        if phase == ("after" if state == "before" else "removed"):
            root.remove(element)
        elif state == "before":
            if element.get("data-dx") is not None:
                element.set("transform", f"translate({element.get('data-dx')} {element.get('data-dy')})")
            for paint in ("fill", "stroke"):
                if element.get(f"data-before-{paint}"):
                    element.set(paint, element.get(f"data-before-{paint}"))
    return ET.tostring(root, encoding="unicode")


if __name__ == "__main__":
    wanted, source_path, target_path = sys.argv[1:]
    if wanted not in ("before", "after"):
        sys.exit("still.py: the state is before or after")
    with open(source_path, encoding="utf-8") as handle:
        drawn = make_still(handle.read(), wanted)
    with open(target_path, "w", encoding="utf-8") as handle:
        handle.write(drawn)
