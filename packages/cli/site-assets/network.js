// Bundle pairings through their category branches. The same layout stays in place on selection.
(() => {
  const tools = JSON.parse(document.querySelector("#network-data").textContent);
  const select = document.querySelector("#network-tool");
  const detail = d3.select("#network-detail");
  const svg = d3.select("#tool-network");
  const categories = d3.groups(tools, tool => tool.category)
    .sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true }));
  const root = d3.hierarchy({ children: categories.map(([category, children]) => ({ category, children })) });
  d3.cluster().size([2 * Math.PI, 264])(root);
  const leaves = root.leaves().filter(node => node.data.id);
  const byId = new Map(leaves.map(node => [node.data.id, node]));
  const pairs = [];
  const neighbours = new Map(tools.map(tool => [tool.id, new Set()]));
  for (const { id, pairsWith } of tools) {
    for (const other of pairsWith) {
      if (!byId.has(other) || id === other || neighbours.get(id).has(other)) continue;
      neighbours.get(id).add(other);
      neighbours.get(other).add(id);
      pairs.push([byId.get(id), byId.get(other)]);
    }
  }
  const palette = ["#6ad4df","#8aa9ff","#b09bf5","#da96ce","#f197ae","#f0b185","#d7c271","#bdd873","#83d396","#70d5b9","#89c9e8","#b3aff2","#e4a6ad"];
  const colour = d3.scaleOrdinal(categories.map(([category]) => category), palette);
  const line = d3.lineRadial().curve(d3.curveBundle.beta(0.82)).angle(n => n.x).radius(n => n.y);
  const edges = svg.append("g").selectAll("path").data(pairs).join("path")
    .attr("class", "network-edge").attr("d", ([a,b]) => line(a.path(b)));
  const arc = d3.arc().innerRadius(272).outerRadius(277);
  for (const group of root.children ?? []) {
    const start = group.children[0].x, end = group.children.at(-1).x;
    svg.append("path").attr("fill", colour(group.data.category))
      .attr("d", arc({startAngle:start - 0.008, endAngle:end + 0.008})).append("title").text(group.data.category);
    const [x,y] = d3.pointRadial((start + end)/2, 295);
    svg.append("text").attr("class","network-index").attr("x",x).attr("y",y)
      .text(group.data.category.split(".")[0]);
  }
  const nodes = svg.append("g").selectAll("g").data(leaves).join("g")
    .attr("transform", n => 'translate(' + d3.pointRadial(n.x,n.y) + ')')
    .on("click", (_, n) => choose(n.data.id));
  nodes.append("circle").attr("r", 5).attr("fill", "transparent");
  const dots = nodes.append("circle").attr("fill", n => colour(n.data.category));
  nodes.append("title").text(n => n.data.name);
  document.querySelector("#network-count").textContent =
    tools.length + " tools · " + pairs.length + " pairings · " + categories.length + " categories";
  function choose(id) {
    select.value = id;
    const adjacent = neighbours.get(id);
    edges.classed("faded", Boolean(id)).classed("traced", ([a,b]) => a.data.id === id || b.data.id === id);
    dots.attr("r", n => n.data.id === id ? 6 : 2.8)
      .attr("opacity", n => !id || n.data.id === id || adjacent.has(n.data.id) ? 1 : 0.18)
      .attr("stroke", n => n.data.id === id ? "white" : "none");
    detail.selectAll("*").remove();
    if (!id) {
      detail.append("h2").text("Categories");
      const list = detail.append("ul").attr("class","network-key");
      for (const [category, members] of categories) {
        const row = list.append("li");
        row.append("i").style("background",colour(category));
        row.append("span").text(category);
        row.append("small").text(members.length);
      }
      return;
    }
    const tool = byId.get(id).data;
    detail.append("h2").text(tool.name);
    detail.append("small").text(tool.category + " · " + tool.tier);
    detail.append("p").text(tool.role);
    detail.append("a").attr("href","tools/" + id + ".html").text("Open tool record →");
    detail.append("h3").text("Paired tools (" + adjacent.size + ")");
    const list = detail.append("ul").attr("class","network-pairs");
    for (const other of [...adjacent].map(key => byId.get(key).data).sort((a,b) => a.name.localeCompare(b.name))) {
      const row = list.append("li");
      row.append("button").text(other.name).on("click", () => { choose(other.id); select.focus(); });
      row.append("small").text(tool.pairsWith.includes(other.id)
        ? (other.pairsWith.includes(id) ? "Both list it" : "Listed here") : "Lists this tool");
    }
  }
  select.addEventListener("change", () => choose(select.value));
  choose("");
})();
