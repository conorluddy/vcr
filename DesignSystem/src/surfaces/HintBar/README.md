# HintBar

One line of help with inline keys, on tip glass, pinned to a corner of the stage.

```jsx
<HintBar>
  Click an element or drag a rectangle. <Kbd>R</Kbd> place <Kbd>ESC</Kbd> cancel
</HintBar>;
```

- A `GlassPanel` at `level="tip"` with `role="note"`. Text is sans 11px `vcr-text-secondary`; keys are `Kbd`.
- `placement` pins it 24px in from a corner of the nearest positioned parent (`bottom-start` by default); `"inline"` leaves it in the flow.
- Content sets the width, up to 560px. Hints describe behaviour, tersely, as the brand book's voice asks.
