import { Button, Field, GlassPanel } from "@vcr/design-system";
import { type FormEvent, useState } from "react";
import { ScreenFrame } from "../../shell/ScreenFrame";
import type { ScreenProps } from "../screen.types";
import styles from "./HomeScreen.module.css";

const SESSION_NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const SESSION_NAME_ERROR =
  "Use lowercase letters, digits, hyphens and underscores, starting with a letter or digit (80 characters at most).";

// === PUBLIC API ===

/** Canvas screen: Home. Explains how a session starts; sessions are made by the agent, not here. */
export function HomeScreen({ navigate }: ScreenProps<"home">) {
  const [sessionName, setSessionName] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const openSession = (event: FormEvent) => {
    event.preventDefault();
    const name = sessionName.trim();
    if (!SESSION_NAME_PATTERN.test(name)) {
      setErrorMessage(SESSION_NAME_ERROR);
      return;
    }
    setErrorMessage(null);
    navigate({ name: "session", workspaceId: name });
  };

  return (
    <ScreenFrame title="VCR Studio" navigate={navigate}>
      <div className={styles.layout}>
        <GlassPanel className={styles.panel}>
          <div className={styles.header}>
            <h2 className={styles.title}>Review designs</h2>
            <p className={styles.subtitle}>
              Your agent renders rounds. You mark what works and send them back.
            </p>
          </div>
          <section className={styles.section} aria-labelledby="start-heading">
            <h3 className={styles.label} id="start-heading">
              START A SESSION
            </h3>
            <p className={styles.body}>
              Ask your agent (Claude Code or Codex with the VCR plugin) for designs. It writes the brief and
              runs <code>vcr studio --session &lt;name&gt; --input brief.json</code>, which opens this page on
              the session.
            </p>
          </section>
          <form className={styles.section} onSubmit={openSession} noValidate aria-labelledby="open-heading">
            <h3 className={styles.label} id="open-heading">
              OPEN A SESSION
            </h3>
            <Field
              label="Session name"
              placeholder="poster-study"
              value={sessionName}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={errorMessage ? true : undefined}
              aria-describedby={errorMessage ? "session-name-error" : undefined}
              onValueChange={setSessionName}
            />
            {errorMessage ? (
              <p className={styles.error} id="session-name-error" role="alert">
                {errorMessage}
              </p>
            ) : null}
            <div>
              <Button type="submit" glyph="→">
                OPEN
              </Button>
            </div>
          </form>
        </GlassPanel>
      </div>
    </ScreenFrame>
  );
}
