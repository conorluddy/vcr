import { Button, Field, Segmented, Tag, Textarea } from "@vcr/design-system";
import { type ChangeEvent, useId } from "react";
import styles from "./BriefForm.module.css";
import { BATCH_SIZES, type BriefDraft, formatByteLength, validateCanvas } from "./briefDraft";

// === PUBLIC API ===

export interface BriefFormProps {
  draft: BriefDraft;
  imageUrl: string | null;
  /** Shown once the person has tried to generate. */
  nameMessage: string | null;
  imageMessage: string | null;
  onChange: (patch: Partial<BriefDraft>) => void;
  onImageChosen: (file: File) => void;
  onImageRemoved: () => void;
}

const ROLE_OPTIONS = [
  { value: "fixed", label: "FIXED" },
  { value: "reference", label: "REFERENCE" },
] as const;

const BATCH_OPTIONS = BATCH_SIZES.map((size) => String(size));

/** The brief's fields: name, direction, exact copy, canvas size, imagery and batch size. */
export function BriefForm(props: BriefFormProps) {
  const { draft, onChange } = props;
  const canvas = validateCanvas(draft);
  const widthMessage = canvas.isValid ? null : canvas.widthMessage;
  const heightMessage = canvas.isValid ? null : canvas.heightMessage;

  return (
    <div className={styles.form}>
      <div>
        <Field
          label="Workspace name"
          className={styles.nameField}
          value={draft.name}
          placeholder="Context poster"
          aria-invalid={props.nameMessage ? true : undefined}
          onValueChange={(name) => onChange({ name })}
        />
        <FieldMessage message={props.nameMessage} />
      </div>
      <Textarea
        label="Design direction"
        value={draft.direction}
        rows={3}
        placeholder="What should it feel like? What is open to variation?"
        onValueChange={(direction) => onChange({ direction })}
      />
      <CopyLines lines={draft.requiredCopy} onChange={(requiredCopy) => onChange({ requiredCopy })} />
      <div className={styles.row}>
        <div className={styles.grow}>
          <Field
            label="Canvas width"
            unit="PX"
            inputMode="numeric"
            value={draft.widthText}
            aria-invalid={widthMessage ? true : undefined}
            onValueChange={(widthText) => onChange({ widthText })}
          />
          <FieldMessage message={widthMessage} />
        </div>
        <div className={styles.grow}>
          <Field
            label="Canvas height"
            unit="PX"
            inputMode="numeric"
            value={draft.heightText}
            aria-invalid={heightMessage ? true : undefined}
            onValueChange={(heightText) => onChange({ heightText })}
          />
          <FieldMessage message={heightMessage} />
        </div>
      </div>
      <ImagerySection {...props} />
      <div className={styles.group}>
        <span className={styles.label} id="batch-size-label">
          BATCH SIZE
        </span>
        <Segmented
          aria-label="Variants per round"
          options={BATCH_OPTIONS}
          value={String(draft.batchSize)}
          isStretched
          onValueChange={(value) => {
            const batchSize = BATCH_SIZES.find((size) => String(size) === value);
            if (batchSize) {
              onChange({ batchSize });
            }
          }}
        />
      </div>
    </div>
  );
}

// === PRIVATE HELPERS ===

function FieldMessage({ message }: { message: string | null }) {
  return message ? (
    <p className={styles.error} role="alert">
      {message}
    </p>
  ) : null;
}

function CopyLines({
  lines,
  onChange,
}: {
  lines: readonly string[];
  onChange: (lines: readonly string[]) => void;
}) {
  const headingId = useId();
  return (
    <div className={styles.group}>
      <div className={styles.labelRow}>
        <span className={styles.label} id={headingId}>
          REQUIRED COPY
        </span>
        <span className={styles.label}>RENDERED EXACTLY</span>
      </div>
      <ul className={styles.copyList} aria-labelledby={headingId}>
        {lines.map((line, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: lines are edited in place by position.
          <li className={styles.copyLine} key={index}>
            <span className={styles.lineNumber}>{String(index + 1).padStart(2, "0")}</span>
            <input
              className={styles.lineInput}
              aria-label={`Copy line ${index + 1}`}
              value={line}
              onChange={(event) =>
                onChange(lines.map((existing, at) => (at === index ? event.target.value : existing)))
              }
            />
            <Tag variant="solid">FIXED</Tag>
            <Button
              variant="text"
              aria-label={`Remove line ${index + 1}`}
              onClick={() => onChange(lines.filter((_, at) => at !== index))}
            >
              ×
            </Button>
          </li>
        ))}
        <li className={styles.addLine}>
          <Button variant="text" onClick={() => onChange([...lines, ""])}>
            + ADD LINE
          </Button>
        </li>
      </ul>
    </div>
  );
}

function ImagerySection({
  draft,
  imageUrl,
  imageMessage,
  onChange,
  onImageChosen,
  onImageRemoved,
}: BriefFormProps) {
  const { image } = draft;
  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      onImageChosen(file);
    }
  };
  return (
    <div className={styles.group}>
      <span className={styles.label}>IMAGERY · OPTIONAL</span>
      {image ? (
        <div className={styles.asset}>
          {imageUrl ? (
            <img className={styles.thumb} src={imageUrl} alt="" />
          ) : (
            <div className={styles.thumb} />
          )}
          <div className={styles.assetText}>
            <div className={styles.assetName}>{image.fileName}</div>
            <div className={styles.assetMeta}>
              {image.widthPx} × {image.heightPx} PX · {formatByteLength(image.byteLength)}
            </div>
          </div>
          <Segmented
            aria-label="Asset role"
            options={ROLE_OPTIONS}
            value={image.role}
            onValueChange={(role) =>
              onChange({ image: { ...image, role: role === "fixed" ? "fixed" : "reference" } })
            }
          />
          <Button variant="text" aria-label="Remove image" onClick={onImageRemoved}>
            ×
          </Button>
        </div>
      ) : (
        <label className={styles.upload}>
          <span>+ ADD IMAGE</span>
          <input
            className={styles.fileInput}
            type="file"
            accept="image/*"
            aria-label="Add image"
            onChange={handleFile}
          />
        </label>
      )}
      <FieldMessage message={imageMessage} />
      <span className={styles.hint}>
        Reference imagery guides the look. A fixed asset appears in every design unaltered.
      </span>
    </div>
  );
}
