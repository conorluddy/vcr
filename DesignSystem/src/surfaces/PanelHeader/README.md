# PanelHeader

Header row of a tray, sheet or popover: a mono heading, a trailing slot at the far end, and a divider below.

```jsx
<PanelHeader title="R4 · Input summary" trailing="27 Nov 14:02" />
<PanelHeader title="Marks" trailing={<IconButton glyph="×" label="Close" />} />
```

- Heading as `vcr-mono-heading`: 9px caps at `vcr-tracking-heading`, `vcr-text-strong`. Trailing text is `vcr-text-tertiary` at `vcr-tracking-ui`.
- Pads 12px by 14px, the panel inset, with a `vcr-line-divider` border under it.
- Sits flush at the top of its `GlassPanel`; the panel's body follows directly.
