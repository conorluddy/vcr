import { ScreenFrame } from "../../shell/ScreenFrame";
import { PlaceholderScreen } from "../PlaceholderScreen";
import type { ScreenProps } from "../screen.types";

// === PUBLIC API ===

/** Canvas screen: 01 Brief. PRD-0001 §2. */
export function BriefScreen({ navigate }: ScreenProps<"brief">) {
  return (
    <ScreenFrame title="New exploration" navigate={navigate}>
      <PlaceholderScreen canvasScreen="01 Brief" prdSection="§2" />
    </ScreenFrame>
  );
}
