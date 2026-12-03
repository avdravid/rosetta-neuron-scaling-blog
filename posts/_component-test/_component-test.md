---
title: "Component pipeline test"
author: "Amil Dravid"
date: "2026-11-23"
description: "Throwaway page that proves the static/rosetta/components loader. Not part of the post."
hidden: true
---

<!-- Throwaway test page for static/rosetta/components/. Keep hidden: true. -->

## First heading

Text before the figure, with inline math $|\mathcal{R}| = c\,x^{\alpha}$ to check KaTeX still renders around components.

<div class="rv-figure" data-component="demo-hello" data-height="240">
<div class="rv-fallback">
A synthetic curve $y = x^{\alpha}$ on log-log axes, with a slider for $\alpha$. This text is what readers without JavaScript (and screen readers) get.
</div>
<div class="rv-caption">
**Demo figure.** Body-width instance. Drag the slider to change $\alpha$. Not paper data.
</div>
</div>

A second instance of the same component, page width, to check that ids stay unique and the module loads once.

<div class="rv-figure l-page" data-component="demo-hello" data-height="240">
<div class="rv-fallback">
Same synthetic curve, wider layout.
</div>
<div class="rv-caption">
**Demo figure, wide.** Uses the site's `l-page` class.
</div>
</div>

<div class="rv-figure l-body-outset" data-component="demo-hello" data-height="240">
<div class="rv-fallback">
Same synthetic curve, body-outset layout.
</div>
<div class="rv-caption">
**Demo figure, outset.** Uses the site's `l-body-outset` class.
</div>
</div>

## A heading after the figures

Closing paragraph.
