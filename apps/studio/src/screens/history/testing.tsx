import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { asId, type RoundId, type WorkspaceId } from "../../domain/ids";
import type { Round, RoundParent } from "../../domain/studio.types";
import { createStudioServices, StudioServicesTestProvider } from "../../services/StudioServices";
import type { StudioRepository } from "../../storage/storage.types";
import { brief, newRepository, roundInputs, unwrap } from "../../storage/testing";
import { ThemeProvider } from "../../theme/ThemeContext";

// Test helpers shared by the round history and new round screens.

export const testWorkspaceId = asId<WorkspaceId>("workspace-1");

export async function repositoryWithWorkspace(): Promise<StudioRepository> {
  const repository = await newRepository();
  unwrap(await repository.ensureWorkspace({ id: testWorkspaceId, name: "Context poster", brief }));
  return repository;
}

export async function addRound(
  repository: StudioRepository,
  id: string,
  parent: RoundParent,
  overrides: Partial<Pick<Round["inputs"], "selectedJudgments" | "requestedCount">> = {},
): Promise<Round> {
  const created = unwrap(
    await repository.createRound({
      id: asId<RoundId>(id),
      workspaceId: testWorkspaceId,
      parent,
      inputs: { ...roundInputs(overrides.requestedCount ?? 2), ...overrides },
    }),
  );
  return created.data.round;
}

export function renderWithServices(repository: StudioRepository, screen: ReactElement) {
  return render(
    <StudioServicesTestProvider services={createStudioServices(repository)}>
      <ThemeProvider>{screen}</ThemeProvider>
    </StudioServicesTestProvider>,
  );
}
