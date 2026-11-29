import { ScreenFrame } from "../../shell/ScreenFrame";
import { PlaceholderScreen } from "../PlaceholderScreen";
import type { ScreenProps } from "../screen.types";

// === PUBLIC API ===

/** Canvas screen: 05 Category settings. PRD-0001 §6. */
export function CategorySettingsScreen({ navigate }: ScreenProps<"categories">) {
  return (
    <ScreenFrame title="Categories" navigate={navigate}>
      <PlaceholderScreen canvasScreen="05 Category settings" prdSection="§6" />
    </ScreenFrame>
  );
}
