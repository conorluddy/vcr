# Select

Cycling select: each press advances to the next option, wrapping, and shows its position (01/03).

```jsx
<Select label="Mode" options={["Auto", "Fixed", "Off"]} value={mode} onValueChange={setMode} />;
<Select
  label="Category"
  density="compact"
  options={categories}
  value={category}
  onValueChange={setCategory}
/>;
```

- For two to five short options. A real dropdown is not designed yet.
- 28px, `vcr-fill-field`, `vcr-line` border (hover `vcr-line-hover`); value in sans 12px bone, position in mono `vcr-text-tertiary`.
- `density="compact"` is an inline trigger for a row or a top bar: mono 9px caps at `vcr-tracking-ui`, `vcr-text-primary`, a `vcr-line-strong` box with no fill, and ▾ in place of the position (screen readers still hear it).
- With no options it renders disabled with "—".
