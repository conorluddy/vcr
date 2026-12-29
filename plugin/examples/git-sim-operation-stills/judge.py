"""Read the commit graph a viewer would see in an SVG still, and the one real Git reports, in the same form.

The picture side uses drawn positions and visible text only: which disc an arrow
points at, which disc a label sits above, what is written under a disc. git-sim's
own data-sha and data-parents are not used.
"""
import math
import re
import subprocess
import xml.etree.ElementTree as ET
from collections import Counter


LINE = "{http://www.w3.org/2000/svg}line"


def reachable(labels, parents):
    """Labels plus every commit they lead to, each written "subject <- parent + parent" (two commits can share a subject)."""
    seen, queue = set(), list(labels.values())
    while queue:
        key = queue.pop()
        if key not in seen:
            seen.add(key)
            queue += parents.get(key, [])
    commits = sorted(f"{key[1]} <- {' + '.join(sorted(p[1] for p in parents.get(key, []))) or 'nothing'}" for key in seen)
    return {"labels": {name: labels[name][1] for name in sorted(labels)}, "commits": commits}


def real_graph(repo):
    def git(*args):
        return subprocess.run(["git", "-C", repo, *args], check=True, capture_output=True, text=True).stdout
    commits = [line.split("\t") for line in git("log", "--all", "HEAD", "--format=%H%x09%P%x09%s").splitlines()]
    key = {sha: (sha, subject) for sha, _, subject in commits}
    parents = {key[sha]: [key[p] for p in above.split()] for sha, above, _ in commits}
    refs = [line.split() for line in git("for-each-ref", "--format=%(refname:short) %(objectname)", "refs/heads").splitlines()]
    labels = {name: key[sha] for name, sha in refs}
    labels["HEAD"] = key[git("rev-parse", "HEAD").strip()]
    return reachable(labels, parents)


def number(element, name):
    return float(element.get(name))


def shifted(element):
    match = re.match(r"translate\((\S+) (\S+)\)", element.get("transform", ""))
    return (float(match[1]), float(match[2])) if match else (0.0, 0.0)


def points(element):
    return [tuple(map(float, pair.split(","))) for pair in element.get("points").split()]


def drawn_texts(root):
    for element in root:
        if element.tag.endswith("text"):
            dx, dy = shifted(element)
            x = number(element, "x") + dx
            yield {"x": x, "right": x + float(element.get("textLength", 0)), "y": number(element, "y") + dy,
                   "text": "".join(element.itertext()), "role": element.get("data-role")}


def drawn_graph(svg_text):
    root = ET.fromstring(svg_text)
    discs = [(number(e, "cx"), number(e, "cy"), number(e, "r")) for e in root
             if e.tag.endswith("circle") and e.get("data-role") == "commit"]
    texts = list(drawn_texts(root))

    def subject(disc):
        x, y, r = disc
        under = sorted((t for t in texts if r < t["y"] - y < 3.2 * r and t["role"] == "commit-label"), key=lambda t: t["y"])
        first = next((t for t in under if t["x"] < x < t["right"]), None)
        # wrapped lines are left-aligned with the first one
        return " ".join(t["text"].strip() for t in under if abs(t["x"] - first["x"]) < r / 2) if first else ""
    key = {disc: (disc, subject(disc)) for disc in discs}

    def aimed_at(tip, base):
        for x, y, r in discs:
            if math.dist(tip, (x, y)) < r:
                hidden_heads.append(subject((x, y, r)))  # the disc covers the arrowhead
                return (x, y, r)
        length = math.dist(tip, base)
        ux, uy = (tip[0] - base[0]) / length, (tip[1] - base[1]) / length
        hits = []
        for x, y, r in discs:
            ahead, aside = (x - tip[0]) * ux + (y - tip[1]) * uy, abs((x - tip[0]) * uy - (y - tip[1]) * ux)
            if ahead > 0 and aside < r:
                hits.append((ahead, (x, y, r)))
        return min(hits)[1] if hits else None

    # An arrow is a filled three-point head and a body drawn just before it (line, curve) or just after it (dots).
    parents, hidden_heads, children = {}, [], list(root)
    for index, head in enumerate(children):
        if not head.tag.endswith("polygon") or head.get("data-role") != "edge" or head.get("data-kind") == "origin":
            continue
        tip, *back = points(head)
        target = aimed_at(tip, (sum(p[0] for p in back) / len(back), sum(p[1] for p in back) / len(back)))
        body = children[index - 1]
        if body.tag == LINE:
            tail = (number(body, "x1"), number(body, "y1"))
        elif body.tag.endswith("polyline"):
            tail = points(body)[0]
        elif body.tag.endswith("path"):
            tail = tuple(float(v) for v in body.get("d").split()[1:3])
        else:
            tail = (number(children[index + 1], "cx"), number(children[index + 1], "cy"))
        source = min((d for d in discs if d != target), key=lambda d: math.dist(d[:2], tail) - d[2])
        if target:
            parents.setdefault(key[source], []).append(key[target])

    labels = {}
    for pill in root:
        if pill.tag.endswith("rect") and pill.get("data-role") == "ref":
            dx, dy = shifted(pill)
            x, y = number(pill, "x") + number(pill, "width") / 2 + dx, number(pill, "y") + dy
            name = next(t["text"] for t in texts if t["role"] == "ref" and abs((t["x"] + t["right"]) / 2 - x) < 3
                        and 0 < t["y"] - y < number(pill, "height"))
            below = [d for d in discs if abs(d[0] - x) < d[2] and d[1] > y]
            labels[name] = key[min(below, key=lambda d: d[1])]
    graph = reachable(labels, parents)
    graph["hidden_heads"] = hidden_heads
    return graph


def text_overlaps(svg_text):
    """Pairs of commit texts whose boxes overlap on the same line."""
    texts = [t for t in drawn_texts(ET.fromstring(svg_text)) if t["role"] == "commit-label"]
    return [[a["text"], b["text"]] for i, a in enumerate(texts) for b in texts[i + 1:]
            if abs(a["y"] - b["y"]) < 4 and a["x"] < b["right"] and b["x"] < a["right"]]


def differences(drawn, real):
    """What a viewer would get wrong; empty when the picture and Git agree."""
    found = []
    for name, subject in real["labels"].items():
        if name not in drawn["labels"]:
            found.append(f"label {name} not drawn")
        elif drawn["labels"][name] != subject:
            found.append(f"label {name} on '{drawn['labels'][name]}', Git has '{subject}'")
    found += [f"label {name} does not exist in Git" for name in drawn["labels"] if name not in real["labels"]]
    drawn_count, real_count = Counter(drawn["commits"]), Counter(real["commits"])
    found += [f"not drawn: {commit}" for commit in sorted((real_count - drawn_count).elements())]
    found += [f"not in Git: {commit}" for commit in sorted((drawn_count - real_count).elements())]
    return found
