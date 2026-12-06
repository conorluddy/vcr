// @dsCard height=110
import { GlassPanel, IconButton, PanelHeader } from "../../index";
import { renderPreview } from "../../preview/renderPreview";

renderPreview(
  <GlassPanel style={{ width: 312 }}>
    <PanelHeader title="R4 · Input summary" trailing="27 Nov 14:02" />
    <PanelHeader title="Marks" trailing={<IconButton glyph="×" label="Close" />} />
  </GlassPanel>,
);
