# MetaLine

Mono caps facts joined by `·`, e.g. `M-01 · V-07 · R1 ↗`. It owns the separator, so no screen types one.

```jsx
<MetaLine items={["07 / 20", "1080 × 1350"]} />
<MetaLine items={["M-09", "V-14", "R2", "Parent round"]} isLink />
```

- Set as the `vcr-mono-meta` type style: 9px, `vcr-tracking-ui`, uppercase, tabular figures, in `vcr-text-tertiary`. Pass `style={{ color }}` for a stronger line.
- Empty items (`""`, `null`, `undefined`, `false`) are skipped, so optional facts need no conditionals.
- `isLink` appends ↗. The line is text only; wrap it in a button or link when it opens something.
