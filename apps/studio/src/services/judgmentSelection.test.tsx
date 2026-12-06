import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, test } from "vitest";
import { asId, type JudgmentId, type WorkspaceId } from "../domain/ids";
import { useJudgmentSelection } from "./judgmentSelection";

const workspaceId = asId<WorkspaceId>("ws-1");
const judgmentId = asId<JudgmentId>("j-1");

describe("useJudgmentSelection", () => {
  beforeEach(() => window.localStorage.clear());

  test("a selection made on one screen is seen by another", () => {
    const markedDetails = renderHook(() => useJudgmentSelection(workspaceId));
    const newRound = renderHook(() => useJudgmentSelection(workspaceId));
    act(() => markedDetails.result.current.toggle(judgmentId));
    expect(newRound.result.current.selectedJudgmentIds).toEqual([judgmentId]);
  });

  test("toggling twice deselects", () => {
    const { result } = renderHook(() => useJudgmentSelection(workspaceId));
    act(() => result.current.toggle(judgmentId));
    act(() => result.current.toggle(judgmentId));
    expect(result.current.isSelected(judgmentId)).toBe(false);
  });

  test("selections are kept per workspace", () => {
    const first = renderHook(() => useJudgmentSelection(workspaceId));
    const second = renderHook(() => useJudgmentSelection(asId<WorkspaceId>("ws-2")));
    act(() => first.result.current.toggle(judgmentId));
    expect(second.result.current.selectedJudgmentIds).toEqual([]);
  });
});
