# Readout

Label-over-value readout cell in tabular mono, for facts the machine reports.

```jsx
<Readout label="SIZE" value="1080 × 1350 PX" />;
<Readout label="AUDIENCE" variant="text" value="Festival-goers, 25 to 40" />;
```

- Label in `vcr-text-quiet` at `vcr-font-size-micro`, tracked; value in `vcr-bone`, tabular figures.
- `variant="text"` sets the value in sans 12px `vcr-text-primary`, for a person's words (a brief summary) rather than a machine fact. The label stays the same.
- Write units in caps (PX) and an empty value as "—".
