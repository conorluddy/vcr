# Divider

1px hairline rule: a horizontal border between list rows, or a vertical rule between items in a top bar. Decorative.

```jsx
<Divider />
<Divider orientation="vertical" tone="strong" />
```

- `tone="divider"` (default) is `vcr-line-divider`, for row borders; `tone="strong"` is `vcr-line-strong`, for top-bar rules.
- A horizontal rule fills its container. A vertical rule is `lengthPx` tall, 14px by default.
- Hairlines sit below 3:1 by intent; never let a divider carry state on its own.
