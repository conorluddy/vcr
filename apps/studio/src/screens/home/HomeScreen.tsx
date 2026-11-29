import { ScreenFrame } from "../../shell/ScreenFrame";
import { PlaceholderScreen } from "../PlaceholderScreen";
import type { ScreenProps } from "../screen.types";

// === PUBLIC API ===

/** Canvas screen: Home. PRD-0001 §1. */
export function HomeScreen({ navigate }: ScreenProps<"home">) {
  return (
    <ScreenFrame title="VCR Studio" navigate={navigate}>
      <PlaceholderScreen canvasScreen="Home" prdSection="§1" />
    </ScreenFrame>
  );
}
