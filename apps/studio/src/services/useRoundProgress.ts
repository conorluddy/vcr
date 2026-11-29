import { useEffect, useState } from "react";
import type { RoundId } from "../domain/ids";
import type { RoundProgress } from "./GenerationRunner";
import { useStudioServices } from "./StudioServices";

// === PUBLIC API ===

/** Live generation progress for a round. Starts or resumes its pending work, never a second batch (PRD §2). */
export function useRoundProgress(roundId: RoundId): RoundProgress | null {
  const { generation } = useStudioServices();
  const [progress, setProgress] = useState(() => generation.progressOf(roundId));

  useEffect(() => {
    setProgress(generation.progressOf(roundId));
    const unsubscribe = generation.subscribe(roundId, setProgress);
    void generation.ensureRunning(roundId);
    return unsubscribe;
  }, [generation, roundId]);

  return progress;
}
