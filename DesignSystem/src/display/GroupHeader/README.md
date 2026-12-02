# GroupHeader

Caps group header with a hairline and an optional section code, at the top of a group inside a tray or popover.

```jsx
<GroupHeader title="Typography appearance" code="CONT.02" />;
<GroupHeader index="03" title="Fixed inputs" />;
```

- `title` is set in mono at `vcr-tracking-heading`, `vcr-text-strong`; `code` in `vcr-text-quiet`.
- `index` numbers the section before the title (`03 · FIXED INPUTS`), in `vcr-text-tertiary`, for screens that number their sections.
- Carries a 12px bottom margin; the group's controls follow directly.
