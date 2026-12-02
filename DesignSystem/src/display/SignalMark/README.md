# SignalMark

Square status mark, or a diamond for marks (◆) and faults (◇); decorative, so a code beside it carries the meaning.

```jsx
<SignalMark />
<SignalMark tone="amber" />
<SignalMark tone="quiet" shape="diamond-outline" />
<SignalMark shape="diamond-outline" />
```

- `tone` picks `vcr-signal` (bone), `quiet` (`vcr-text-tertiary`, beside tertiary text such as a round's status in a list), `vcr-signal-amber` or `vcr-signal-phosphor`. The accents appear only here, at 6px.
- `diamond-outline` is a bone outline, which marks a fault in `FaultCard` and `StatusMessage`; with `tone="quiet"` the outline is tertiary.
- `sizePx` defaults to 6 for a square and 8 for a diamond.
