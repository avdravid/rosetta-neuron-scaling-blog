/**
 * demo-hello — pipeline smoke test (NOT a paper figure; synthetic curve only).
 *
 * Proves: loader mount, per-component CSS (export const css), JSON fetch via
 * ctx.json, vendored d3 via ctx.d3(), theme tokens + re-render on theme flip,
 * re-render on resize, reduced-motion-aware draw-in animation, KaTeX label,
 * and an accessible description.
 */

export const css = true;   // loader also loads ./demo-hello.css before mount

export default async function mount(stage, ctx) {
  const [d3, sample] = await Promise.all([
    ctx.d3(),
    ctx.json("components/demo-hello.sample.json"),  // demo-only file; real data lives in static/rosetta/data/
  ]);

  // --- static DOM (built once) -------------------------------------------
  const svg = d3.select(stage).append("svg")
    .attr("role", "img")
    .attr("aria-labelledby", ctx.uid("title"));
  svg.append("title").attr("id", ctx.uid("title"))
    .text("Demo: the curve y = x to the power alpha on log-log axes; the slider sets alpha.");
  const gGrid = svg.append("g").attr("class", "grid viz-grid");
  const gX = svg.append("g").attr("class", "axis viz-axis");
  const gY = svg.append("g").attr("class", "axis viz-axis");
  const path = svg.append("path").attr("fill", "none").attr("stroke-width", 2.5).attr("stroke-linecap", "round");
  const label = svg.append("text").attr("class", "demo-label").attr("text-anchor", "end");

  const controls = d3.select(stage).append("div").attr("class", "rv-controls");
  const lab = controls.append("label");
  const texSpan = lab.append("span").node();
  ctx.tex(texSpan, "\\alpha");
  const input = lab.append("input")
    .attr("type", "range").attr("min", sample.alpha_min).attr("max", sample.alpha_max)
    .attr("step", 0.01).property("value", sample.alpha_init)
    .attr("aria-label", "exponent alpha").node();
  const readout = controls.append("output").attr("class", "rv-readout").node();

  let alpha = +input.value;
  let drawn = ctx.reducedMotion;    // with reduced motion, no draw-in animation

  // --- render (called on mount, theme flip, resize, input) -------------------
  function render() {
    const W = ctx.width();
    const H = Math.max(180, Math.min(320, Math.round(W * 0.5)));
    const m = { top: 16, right: 16, bottom: 34, left: 44 };
    const T = ctx.tokens({
      fg:     ["--viz-ink",     ctx.token("--demo-fg")],
      muted:  ["--viz-ink-2",   ctx.token("--demo-muted")],
      grid:   ["--viz-grid",    ctx.token("--demo-grid")],
      line:   ["--viz-rosetta", ctx.token("--demo-line")],
    });

    svg.attr("width", W).attr("height", H).attr("viewBox", `0 0 ${W} ${H}`);
    const x = d3.scaleLog().domain(d3.extent(sample.x)).range([m.left, W - m.right]);
    const y = d3.scaleLog().domain([1, Math.pow(d3.max(sample.x), sample.alpha_max)])
      .range([H - m.bottom, m.top]);

    const nx = W < 500 ? 3 : 5;
    gGrid.selectAll("line").data(y.ticks(4)).join("line")
      .attr("x1", m.left).attr("x2", W - m.right)
      .attr("y1", (d) => y(d)).attr("y2", (d) => y(d))
      .attr("stroke", T.grid);
    gX.attr("transform", `translate(0,${H - m.bottom})`)
      .call(d3.axisBottom(x).ticks(nx, "~s").tickSizeOuter(0));
    gY.attr("transform", `translate(${m.left},0)`)
      .call(d3.axisLeft(y).ticks(4, "~s").tickSizeOuter(0));
    svg.selectAll(".axis path, .axis line").attr("stroke", T.muted);
    svg.selectAll(".axis text").attr("fill", T.muted);

    const line = d3.line().x((d) => x(d)).y((d) => y(Math.pow(d, alpha)));
    path.attr("d", line(sample.x)).attr("stroke", T.line);
    label.attr("x", W - m.right).attr("y", m.top + 12).attr("fill", T.fg)
      .text(`demo · α = ${alpha.toFixed(2)}`);
    readout.value = alpha.toFixed(2);

    if (!drawn) {  // keep hidden until the draw-in runs
      const L = path.node().getTotalLength();
      path.attr("stroke-dasharray", `${L} ${L}`).attr("stroke-dashoffset", L);
    } else {
      path.attr("stroke-dasharray", null).attr("stroke-dashoffset", null);
    }
  }

  input.addEventListener("input", () => { alpha = +input.value; drawn = true; render(); });
  render();

  // Animation only starts when visible, and ctx.animate jumps to the end with reduced motion.
  ctx.onVisible(() => {
    const L = path.node().getTotalLength();
    ctx.animate(900, (t) => path.attr("stroke-dashoffset", L * (1 - t)),
      { onDone: () => { drawn = true; render(); } });
  });

  return { render };
}
