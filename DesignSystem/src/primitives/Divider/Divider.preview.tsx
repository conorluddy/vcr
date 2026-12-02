// @dsCard height=110
import { Divider } from "../../index";
import { PreviewRow, renderPreview } from "../../preview/renderPreview";

const labelStyle = { fontSize: 12, color: "var(--vcr-text-body)" };

renderPreview(
  <>
    <PreviewRow gapPx={12}>
      <span style={labelStyle}>← Home</span>
      <Divider orientation="vertical" tone="strong" />
      <span style={labelStyle}>Context poster</span>
    </PreviewRow>
    <div style={{ width: 312 }}>
      <div style={{ ...labelStyle, padding: "8px 0" }}>Row one</div>
      <Divider />
      <div style={{ ...labelStyle, padding: "8px 0" }}>Row two</div>
    </div>
  </>,
);
