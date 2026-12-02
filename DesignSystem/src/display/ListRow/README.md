# ListRow

One divided row of a list: a leading ID or mark, a title with an optional meta line under it, and a trailing slot at the far end.

```jsx
<ListRow leading="R2" title="Typography studies" meta={<MetaLine items={["From R1", "◆ 05"]} />} trailing={<SignalMark tone="quiet" />} />
<ListRow depth={2} isSelected title="Type meets image" trailing={<Tag variant="solid">CURRENT</Tag>} />
```

- Title in sans 12px `vcr-text-primary`, truncated with an ellipsis. The consumer supplies the leading, meta and trailing content.
- `density="regular"` pads 10px by 14px, the panel inset; `"compact"` pads 5px by 10px for popover lists.
- `depth` indents by 16px per level for trees such as the round history. Column alignment beyond that belongs to the screen.
- `isSelected` fills with `vcr-fill-active` and adds a 1px bone edge on the leading side, so selection is never carried by colour alone.
- A `vcr-line-divider` border sits under every row; `hasDivider={false}` drops it for the last row.
- The row is not interactive by itself. Pass `onClick`, `role` and `tabIndex`, or put a button in `trailing`.
