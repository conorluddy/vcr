import { describe, expect, test } from "vitest";
import { newRepository, unwrap } from "../storage/testing";
import { DEMO_WORKSPACE_ID, ensureDemoWorkspace } from "./demoWorkspace";
import { createStudioServices } from "./StudioServices";

describe("ensureDemoWorkspace", () => {
  test("creates the demo round with two marked regions, once", async () => {
    const services = createStudioServices(await newRepository());
    unwrap(await ensureDemoWorkspace(services));
    unwrap(await ensureDemoWorkspace(services));
    services.generation.stopAll();
    const regions = unwrap(await services.repository.listRegions({ workspaceId: DEMO_WORKSPACE_ID }));
    const judgments = unwrap(await services.repository.listJudgments({ workspaceId: DEMO_WORKSPACE_ID }));
    expect([regions.length, judgments.length]).toEqual([2, 3]);
  });
});
