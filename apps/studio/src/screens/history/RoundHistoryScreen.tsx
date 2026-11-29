import { ScreenFrame } from "../../shell/ScreenFrame";
import { PlaceholderScreen } from "../PlaceholderScreen";
import type { ScreenProps } from "../screen.types";

// === PUBLIC API ===

/** Canvas screen: 07 Round history. PRD-0001 §8. */
export function RoundHistoryScreen({ navigate }: ScreenProps<"history">) {
  return (
    <ScreenFrame title="Round history" navigate={navigate}>
      <PlaceholderScreen canvasScreen="07 Round history" prdSection="§8" />
    </ScreenFrame>
  );
}
