import { ScreenFrame } from "../../shell/ScreenFrame";
import { PlaceholderScreen } from "../PlaceholderScreen";
import type { ScreenProps } from "../screen.types";

// === PUBLIC API ===

/** Canvas screen: 02 Contact sheet. PRD-0001 §3. */
export function ContactSheetScreen({ navigate }: ScreenProps<"sheet">) {
  return (
    <ScreenFrame title="Contact sheet" navigate={navigate}>
      <PlaceholderScreen canvasScreen="02 Contact sheet" prdSection="§3" />
    </ScreenFrame>
  );
}
