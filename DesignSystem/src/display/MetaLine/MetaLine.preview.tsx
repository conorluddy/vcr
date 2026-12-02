// @dsCard height=96
import { MetaLine } from "../../index";
import { renderPreview } from "../../preview/renderPreview";

renderPreview(
  <>
    <MetaLine items={["07 / 20", "1080 × 1350"]} />
    <MetaLine items={["From R2", "20 designs", "27 Nov"]} />
    <MetaLine items={["M-09", "V-14", "R2", "Parent round"]} isLink />
  </>,
);
