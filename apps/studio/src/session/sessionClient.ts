import type {
  JudgmentsRecord,
  ReferenceManifest,
  RoundRecord,
  SessionBrief,
  VariantRecord,
} from "@vcr/studio-session";
import { fail, type Result, succeed } from "../domain/result";

// The studio server's session API (PRD-0002 §2), served by `vcr studio` on loopback and by the Vite dev server
// over the demo fixture. Documents stay in the contract's snake_case; sessionMapping.ts converts them.

// === TYPES ===

export interface SessionDocument {
  session: string;
  brief: SessionBrief;
  references: ReferenceManifest | null;
  rounds: readonly RoundRecord[];
}

export interface RoundDocument {
  round: RoundRecord;
  variants: readonly VariantRecord[];
  judgments: JudgmentsRecord | null;
}

/** One row of `GET /__vcr/sessions`, newest activity first. */
export interface SessionSummary {
  session: string;
  title: string;
  rounds: number;
  /** The latest round's folder, e.g. "02"; null before the first round. */
  latest_round: string | null;
  latest_round_status: RoundRecord["status"] | null;
  updated_at: string;
}

export interface SessionClient {
  /** Every session in the workspace, newest activity first. */
  listSessions(): Promise<Result<readonly SessionSummary[]>>;
  fetchSession(sessionId: string): Promise<Result<SessionDocument>>;
  /** `directory` is the round folder, e.g. "01". */
  fetchRound(sessionId: string, directory: string): Promise<Result<RoundDocument>>;
  /** Replaces the round's judgments.json; refused once the round is judged. */
  putJudgments(
    sessionId: string,
    directory: string,
    judgments: JudgmentsRecord,
  ): Promise<Result<JudgmentsRecord>>;
  /** Sends the round to the agent: locks its judgments and marks it judged. */
  judgeRound(sessionId: string, directory: string, personNote: string | null): Promise<Result<RoundDocument>>;
  /** Where the browser loads a variant image; `image` is relative to the round folder (variants/v01.png). */
  variantImageUrl(sessionId: string, directory: string, image: string): string;
  /** Where the browser loads a reference image; `file` is relative to references/. */
  referenceImageUrl(sessionId: string, file: string): string;
  /** Calls `onChange` whenever a file in the session folder changes. Returns the unsubscribe. */
  subscribe(sessionId: string, onChange: () => void): () => void;
}

// === PUBLIC API ===

export const SESSION_API_ROOT = "/__vcr/sessions";

/** The client the app uses: same-origin fetch and EventSource. */
export function createHttpSessionClient(
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): SessionClient {
  const sessionUrl = (sessionId: string) => `${SESSION_API_ROOT}/${encodeURIComponent(sessionId)}`;
  const roundUrl = (sessionId: string, directory: string) => `${sessionUrl(sessionId)}/rounds/${directory}`;
  const request = async <T>(url: string, init?: RequestInit): Promise<Result<T>> => {
    let response: Response;
    try {
      response = await fetchImpl(url, init);
    } catch (error) {
      return fail(
        "server-unavailable",
        `The studio server did not answer (${String(error)}). Is \`vcr studio\` still running?`,
        true,
      );
    }
    const body = (await response.json().catch(() => null)) as unknown;
    if (response.ok) {
      return succeed(body as T);
    }
    return fail(...describeServerError(response.status, body));
  };
  const write = (method: "PUT" | "POST", body: unknown): RequestInit => ({
    method,
    // The server refuses writes without this header, so a web page elsewhere cannot write judgments.
    headers: { "content-type": "application/json", "x-vcr-studio": "1" },
    body: JSON.stringify(body),
  });

  return {
    async listSessions() {
      const listed = await request<{ sessions: SessionSummary[] }>(SESSION_API_ROOT);
      return listed.ok ? succeed(listed.value.sessions) : listed;
    },
    fetchSession: (sessionId) => request(sessionUrl(sessionId)),
    fetchRound: (sessionId, directory) => request(roundUrl(sessionId, directory)),
    async putJudgments(sessionId, directory, judgments) {
      const saved = await request<{ judgments: JudgmentsRecord }>(
        `${roundUrl(sessionId, directory)}/judgments`,
        write("PUT", judgments),
      );
      return saved.ok ? succeed(saved.value.judgments) : saved;
    },
    judgeRound: (sessionId, directory, personNote) =>
      request(`${roundUrl(sessionId, directory)}/judge`, write("POST", { person_note: personNote })),
    variantImageUrl: (sessionId, directory, image) =>
      `${roundUrl(sessionId, directory)}/variants/${encodeURIComponent(image.replace(/^variants\//, ""))}`,
    referenceImageUrl: (sessionId, file) => `${sessionUrl(sessionId)}/references/${encodeURIComponent(file)}`,
    subscribe(sessionId, onChange) {
      if (typeof EventSource === "undefined") {
        return () => undefined;
      }
      const events = new EventSource(`${sessionUrl(sessionId)}/events`);
      events.addEventListener("change", onChange);
      return () => events.close();
    },
  };
}

// === PRIVATE HELPERS ===

function describeServerError(
  status: number,
  body: unknown,
): [code: "not-found" | "locked" | "invalid-input" | "server-failed", message: string, retryable: boolean] {
  const error = (body as { error?: { code?: string; message?: string; retryable?: boolean } } | null)?.error;
  const message = error?.message ?? `The studio server answered ${status}.`;
  if (status === 404) {
    return ["not-found", message, false];
  }
  if (status === 409) {
    return ["locked", message, false];
  }
  if (status === 400 || status === 422) {
    return ["invalid-input", message, false];
  }
  return ["server-failed", message, error?.retryable ?? status >= 500];
}
