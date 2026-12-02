// @dsCard height=150
import { HintBar, Kbd } from "../../index";
import { renderPreview } from "../../preview/renderPreview";

renderPreview(
  <div style={{ position: "relative", height: 110, background: "var(--vcr-placeholder)" }}>
    <HintBar>
      Click an element or drag a rectangle. <Kbd>R</Kbd> place <Kbd>←↑↓→</Kbd> move <Kbd>ESC</Kbd> cancel
    </HintBar>
  </div>,
);
