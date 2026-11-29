import { ScreenFrame } from "../../shell/ScreenFrame";
import { PlaceholderScreen } from "../PlaceholderScreen";
import type { ScreenProps } from "../screen.types";

// === PUBLIC API ===

/** Canvas screen: 08 New round. PRD-0001 §8–9. */
export function NewRoundScreen({ navigate }: ScreenProps<"newRound">) {
  return (
    <ScreenFrame title="New round" navigate={navigate}>
      <PlaceholderScreen canvasScreen="08 New round" prdSection="§8–9" />
    </ScreenFrame>
  );
}
