// @dsCard height=200
import { ArtworkPlaceholder, WireframeBox } from "../../index";
import { PreviewRow, renderPreview } from "../../preview/renderPreview";

const tileStyle = { width: 120 };

renderPreview(
  <PreviewRow gapPx={14}>
    <ArtworkPlaceholder aspectRatio={4 / 5} style={tileStyle} />
    <ArtworkPlaceholder pattern="hatch" aspectRatio={4 / 5} style={tileStyle} />
    <ArtworkPlaceholder aspectRatio={4 / 5} style={tileStyle}>
      <WireframeBox x={0.1} y={0.08} width={0.8} height={0.22} />
      <WireframeBox x={0.1} y={0.38} width={0.8} height={0.4} />
      <WireframeBox x={0.1} y={0.84} width={0.4} height={0.07} />
    </ArtworkPlaceholder>
  </PreviewRow>,
);
