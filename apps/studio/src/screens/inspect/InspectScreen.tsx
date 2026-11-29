import { ScreenFrame } from "../../shell/ScreenFrame";
import { PlaceholderScreen } from "../PlaceholderScreen";
import type { ScreenProps } from "../screen.types";

// === PUBLIC API ===

/** Canvas screen: 03 Inspect and mark + 04 Region popover. PRD-0001 §4–5. */
export function InspectScreen({ navigate }: ScreenProps<"inspect">) {
  return (
    <ScreenFrame title="Inspect" navigate={navigate}>
      <PlaceholderScreen canvasScreen="03 Inspect and mark + 04 Region popover" prdSection="§4–5" />
    </ScreenFrame>
  );
}
