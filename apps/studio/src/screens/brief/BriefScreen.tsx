import { Button, GlassPanel, StatusMessage } from "@vcr/design-system";
import { useCallback, useEffect, useRef, useState } from "react";
import { useStudioMutation } from "../../services/useStudioMutation";
import { ScreenFrame } from "../../shell/ScreenFrame";
import type { ScreenProps } from "../screen.types";
import { BriefForm } from "./BriefForm";
import { BriefPreview } from "./BriefPreview";
import styles from "./BriefScreen.module.css";
import {
  type BriefDraft,
  clearDraft,
  loadDraft,
  saveDraft,
  shouldPersistImage,
  validateCanvas,
} from "./briefDraft";
import { generateFromDraft } from "./generateFromDraft";

// === PUBLIC API ===

/** Canvas screen: 01 Brief. PRD-0001 §2. */
export function BriefScreen({ navigate }: ScreenProps<"brief">) {
  const [draft, setDraft] = useState<BriefDraft>(loadDraft);
  const [isDraftSaved, setIsDraftSaved] = useState(true);
  const [hasTriedToGenerate, setHasTriedToGenerate] = useState(false);
  const [imageProblem, setImageProblem] = useState<string | null>(null);
  const imageFile = useRef<File | null>(null);
  const isGenerating = useRef(false);
  const { state, run } = useStudioMutation();

  useEffect(() => {
    setIsDraftSaved(saveDraft(draft));
  }, [draft]);

  const updateDraft = useCallback((patch: Partial<BriefDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  }, []);

  const chooseImage = useCallback(async (file: File) => {
    const image = await describeImage(file);
    if (!image.ok) {
      setImageProblem(image.message);
      return;
    }
    imageFile.current = file;
    setImageProblem(null);
    setDraft((current) => ({
      ...current,
      image: { ...image.value, role: current.image?.role ?? "reference" },
    }));
  }, []);

  const removeImage = useCallback(() => {
    imageFile.current = null;
    setImageProblem(null);
    setDraft((current) => ({ ...current, image: null }));
  }, []);

  const generate = async () => {
    setHasTriedToGenerate(true);
    if (isGenerating.current || !draft.name.trim() || !validateCanvas(draft).isValid) {
      return;
    }
    isGenerating.current = true;
    try {
      const blob = draft.image ? (imageFile.current ?? (await blobFromDataUrl(draft.image.dataUrl))) : null;
      const result = await run((repository) => generateFromDraft(repository, draft, blob));
      if (result.ok) {
        clearDraft();
        navigate({ name: "sheet", workspaceId: result.value.workspaceId, roundId: result.value.roundId });
      }
    } finally {
      isGenerating.current = false;
    }
  };

  const imageUrl = useImageUrl(draft, imageFile.current);
  const isSaving = state.status === "saving";

  return (
    <ScreenFrame
      title="New exploration"
      navigate={navigate}
      actions={
        <span className={styles.draftStatus}>
          {isDraftSaved ? "DRAFT · SAVED IN THIS BROWSER" : "DRAFT · NOT SAVED, BROWSER STORAGE IS FULL"}
        </span>
      }
    >
      <div className={styles.layout}>
        <GlassPanel className={styles.panel}>
          <div className={styles.header}>
            <h2 className={styles.title}>Brief</h2>
            <p className={styles.subtitle}>
              Fixed inputs are rendered exactly. Everything else is open to variation.
            </p>
          </div>
          <div className={styles.body}>
            <BriefForm
              draft={draft}
              imageUrl={imageUrl}
              nameMessage={
                hasTriedToGenerate && !draft.name.trim() ? "Name the exploration before generating." : null
              }
              imageMessage={imageProblem}
              onChange={updateDraft}
              onImageChosen={(file) => void chooseImage(file)}
              onImageRemoved={removeImage}
            />
          </div>
          <div className={styles.footer}>
            {state.status === "failed" ? (
              <StatusMessage
                className={styles.failure}
                code="E · GENERATE FAILED"
                markShape="diamond-outline"
                role="alert"
              >
                {state.error.message}
              </StatusMessage>
            ) : (
              <span className={styles.footerNote}>Opens the contact sheet immediately.</span>
            )}
            <Button
              glyph={state.status === "failed" ? "↻" : "→"}
              disabled={isSaving}
              onClick={() => void generate()}
            >
              {isSaving
                ? "STARTING…"
                : state.status === "failed"
                  ? `RETRY ${draft.batchSize}`
                  : `GENERATE ${draft.batchSize}`}
            </Button>
          </div>
        </GlassPanel>
        <BriefPreview draft={draft} imageUrl={imageUrl} />
      </div>
    </ScreenFrame>
  );
}

// === PRIVATE HELPERS ===

type ImageDescription =
  | { ok: true; value: NonNullable<BriefDraft["image"]> }
  | { ok: false; message: string };

async function describeImage(file: File): Promise<ImageDescription> {
  if (!file.type.startsWith("image/")) {
    return { ok: false, message: `${file.name} is not an image. Choose a PNG, JPEG, WebP or similar file.` };
  }
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    bitmap.close();
    const dataUrl = shouldPersistImage(file.size) ? await readAsDataUrl(file) : null;
    return {
      ok: true,
      value: {
        fileName: file.name,
        mimeType: file.type,
        widthPx: width,
        heightPx: height,
        byteLength: file.size,
        role: "reference",
        dataUrl,
      },
    };
  } catch {
    return { ok: false, message: `${file.name} could not be read as an image. Try another file.` };
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function blobFromDataUrl(dataUrl: string | null): Promise<Blob | null> {
  return dataUrl ? (await fetch(dataUrl)).blob() : null;
}

/** The stored data URL after a reload, otherwise an object URL for the file chosen this session. */
function useImageUrl(draft: BriefDraft, file: File | null): string | null {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const fileName = draft.image?.fileName;
  useEffect(() => {
    if (!file || !fileName || typeof URL.createObjectURL !== "function") {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, fileName]);
  return objectUrl ?? draft.image?.dataUrl ?? null;
}
