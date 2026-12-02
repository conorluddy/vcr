// @dsCard height=200
import { ListRow, MetaLine, SignalMark, Tag } from "../../index";
import { renderPreview } from "../../preview/renderPreview";

const idStyle = { fontFamily: "var(--font-vcr-mono)", fontSize: 11.5, letterSpacing: "0.06em", width: 28 };

renderPreview(
  <div style={{ width: 520 }}>
    <ListRow
      leading={<span style={idStyle}>R1</span>}
      title="First pass"
      trailing={<MetaLine items={["20 designs", "25 Nov"]} />}
    />
    <ListRow
      depth={1}
      leading={<span style={idStyle}>R2</span>}
      title="Typography studies"
      meta={<MetaLine items={["From R1", "◆ 05"]} />}
      trailing={<SignalMark tone="quiet" />}
    />
    <ListRow
      depth={2}
      isSelected
      leading={<span style={idStyle}>R4</span>}
      title="Type meets image"
      trailing={<Tag variant="solid">CURRENT</Tag>}
    />
    <ListRow density="compact" title="Compact row, as in a popover list" trailing="03" />
  </div>,
);
