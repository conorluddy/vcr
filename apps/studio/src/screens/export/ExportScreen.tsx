import { ScreenFrame } from "../../shell/ScreenFrame";
import { PlaceholderScreen } from "../PlaceholderScreen";
import type { ScreenProps } from "../screen.types";

// === PUBLIC API ===

/** Canvas screen: 09 Export. PRD-0001 §10. */
export function ExportScreen({ navigate }: ScreenProps<"export">) {
  return (
    <ScreenFrame title="Export" navigate={navigate}>
      <PlaceholderScreen canvasScreen="09 Export" prdSection="§10" />
    </ScreenFrame>
  );
}
