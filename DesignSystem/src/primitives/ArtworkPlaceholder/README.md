# ArtworkPlaceholder

Stand-in for the person's artwork on tiles, crops and stages: a solid placeholder field, the −45° hatch, optional wireframe boxes, or the real image once one exists.

```jsx
<ArtworkPlaceholder aspectRatio={4 / 5} />
<ArtworkPlaceholder pattern="hatch" aspectRatio={4 / 5} />
<ArtworkPlaceholder aspectRatio={4 / 5}>
  <WireframeBox x={0.1} y={0.08} width={0.8} height={0.22} />
</ArtworkPlaceholder>
<ArtworkPlaceholder src={pngUrl} alt="Context poster, V-07" />
```

- `pattern="solid"` (default) is `vcr-placeholder`, for artwork not supplied; `"hatch"` stripes `vcr-hatch-ink` over `vcr-hatch-light`, for imagery to come and failed renders.
- `WireframeBox` draws a 1px `vcr-placeholder-stroke` outline, placed by fractions (0 to 1) of the placeholder's size.
- With `src`, the image fills the box (`object-fit: cover`) over `vcr-artboard-backing`, and the pattern and wireframe children are dropped.
- The placeholder is theme-independent, like the artwork it stands for. The consumer sets width, or height when there is no `aspectRatio`.
