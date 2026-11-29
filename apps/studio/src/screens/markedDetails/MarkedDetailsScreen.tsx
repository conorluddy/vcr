import { ScreenFrame } from "../../shell/ScreenFrame";
import { PlaceholderScreen } from "../PlaceholderScreen";
import type { ScreenProps } from "../screen.types";

// === PUBLIC API ===

/** Canvas screen: 06 Marked details. PRD-0001 §7. */
export function MarkedDetailsScreen({ navigate }: ScreenProps<"marked">) {
  return (
    <ScreenFrame title="Marked details" navigate={navigate}>
      <PlaceholderScreen canvasScreen="06 Marked details" prdSection="§7" />
    </ScreenFrame>
  );
}
