import { describe, expect, test } from "vitest";
import { newRepository, unwrap } from "../storage/testing";
import { openLaunchSession, sessionWorkspaceId } from "./launchSession";

describe("openLaunchSession", () => {
  test("a complete seed creates one workspace and round, and a repeat lands on the same sheet", async () => {
    const repository = await newRepository();
    const seed = {
      name: "Poster",
      brief: "Quiet and technical",
      copy: "Build context.\nThis winter",
      count: 10,
    } as const;
    const first = unwrap(await openLaunchSession(repository, "poster", seed));
    const second = unwrap(await openLaunchSession(repository, "poster", null));
    expect(second.path).toBe(first.path);
    expect(first.path).toBe("/w/session-poster/r/session-poster-r1");
    const workspace = unwrap(await repository.getWorkspace(sessionWorkspaceId("poster")));
    expect(workspace.brief.requiredCopy).toEqual(["Build context.", "This winter"]);
    expect(unwrap(await repository.listRounds(workspace.id))).toHaveLength(1);
  });

  test("a partial seed opens the new-exploration form and creates nothing", async () => {
    const repository = await newRepository();
    const outcome = unwrap(await openLaunchSession(repository, "draft", { brief: "Only a brief" }));
    expect(outcome.path).toBe("/new");
    expect(unwrap(await repository.listWorkspaces())).toHaveLength(0);
  });

  test("a reopen without a seed or workspace lands on home", async () => {
    const outcome = unwrap(await openLaunchSession(await newRepository(), "nothing", null));
    expect(outcome.path).toBe("/");
  });
});
