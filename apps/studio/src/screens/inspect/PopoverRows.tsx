import { Button, Chip, JudgmentRow, type Rating, StarRating, Textarea } from "@vcr/design-system";
import { useState } from "react";
import type { CategoryId } from "../../domain/ids";
import type { Category, Judgment } from "../../domain/studio.types";
import styles from "./Inspect.module.css";

// The pieces of the region popover (PRD §5): a row per category, other judgments, a separate note and the legend.

// === PUBLIC API ===

export interface CategoryRowProps {
  category: Category;
  judgment: Judgment | undefined;
  onRate: (rating: Rating) => void;
  /** An empty note removes it. */
  onSaveNote: (note: string) => void;
}

/** One category's stars, saved on tap. A note added here qualifies this row's rating. */
export function CategoryRow({ category, judgment, onRate, onSaveNote }: CategoryRowProps) {
  const rating = judgment?.rating ?? 0;
  return (
    <div className={styles.popoverRow}>
      <JudgmentRow
        category={category.name}
        rating={rating}
        note={judgment?.note ?? undefined}
        isActive={rating !== 0}
        onRatingChange={onRate}
        onClear={() => onRate(0)}
      />
      <NoteEditor note={judgment?.note ?? null} subject={category.name} onSave={onSaveNote} />
    </div>
  );
}

export interface OtherJudgmentRowProps {
  judgment: Judgment;
  categoryName: string | undefined;
  onRate: (rating: Rating) => void;
  onSaveNote: (note: string) => void;
  onDelete: () => void;
}

/** A judgment not on a category row, e.g. a separate note. Editing it touches only it. */
export function OtherJudgmentRow({
  judgment,
  categoryName,
  onRate,
  onSaveNote,
  onDelete,
}: OtherJudgmentRowProps) {
  const subject = categoryName ?? "No category";
  return (
    <div className={styles.popoverRow}>
      <JudgmentRow
        category={categoryName}
        rating={judgment.rating}
        note={judgment.note ?? undefined}
        isActive={judgment.rating !== 0}
        onRatingChange={onRate}
        onClear={() => onRate(0)}
      />
      <div className={styles.rowActions}>
        <NoteEditor note={judgment.note} subject={subject} onSave={onSaveNote} />
        <button
          type="button"
          className={styles.textAction}
          aria-label={`Delete judgment: ${subject}`}
          onClick={onDelete}
        >
          DELETE
        </button>
      </div>
    </div>
  );
}

export interface SeparateNoteValue {
  categoryId: CategoryId | null;
  rating: Rating;
  note: string;
}

export interface SeparateNoteFormProps {
  categories: readonly Category[];
  onSave: (value: SeparateNoteValue) => void;
  onCancel: () => void;
}

/** "+ Add note": a new judgment with its own optional category and rating. */
export function SeparateNoteForm({ categories, onSave, onCancel }: SeparateNoteFormProps) {
  const [categoryId, setCategoryId] = useState<CategoryId | null>(null);
  const [rating, setRating] = useState<Rating>(0);
  const [note, setNote] = useState("");
  const canSave = rating !== 0 || note.trim() !== "";
  return (
    <section className={styles.separateNote} aria-label="Separate note">
      <h3 className={styles.sectionLabel}>SEPARATE NOTE</h3>
      <fieldset className={styles.chips} aria-label="Category for this note">
        <Chip isSelected={categoryId === null} onClick={() => setCategoryId(null)}>
          NONE
        </Chip>
        {categories.map((category) => (
          <Chip
            key={category.id}
            isSelected={categoryId === category.id}
            onClick={() => setCategoryId(category.id)}
          >
            {category.name.toUpperCase()}
          </Chip>
        ))}
      </fieldset>
      <StarRating value={rating} onRatingChange={setRating} density="list" label="Rating for this note" />
      <Textarea label="Note" rows={2} value={note} onValueChange={setNote} maxLength={600} />
      <div className={styles.rowActions}>
        <Button variant="text" onClick={onCancel}>
          CANCEL
        </Button>
        <Button
          variant="secondary"
          disabled={!canSave}
          onClick={() => onSave({ categoryId, rating, note: note.trim() })}
        >
          SAVE NOTE
        </Button>
      </div>
    </section>
  );
}

/** What each rating means and does if the judgment is later sent to a round. */
export function RatingLegend() {
  return (
    <table className={styles.legend}>
      <caption className="vcr-visually-hidden">What ratings mean</caption>
      <thead>
        <tr>
          <th scope="col">RATING</th>
          <th scope="col">MEANS</th>
          <th scope="col">IF SENT TO A ROUND</th>
        </tr>
      </thead>
      <tbody>
        {LEGEND_ROWS.map(([rating, meaning, use]) => (
          <tr key={rating}>
            <th scope="row">{rating}</th>
            <td>{meaning}</td>
            <td>{use}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// === PRIVATE HELPERS ===

const LEGEND_ROWS: ReadonlyArray<readonly [string, string, string]> = [
  ["○ Unrated", "Collected for later", "Context only"],
  ["− 1–2 ★", "Negative", "Avoid the treatment"],
  ["■ 3 ★", "Neutral", "Comparison context"],
  ["+ 4–5 ★", "Positive", "Draw on the treatment"],
];

interface NoteEditorProps {
  note: string | null;
  subject: string;
  onSave: (note: string) => void;
}

function NoteEditor({ note, subject, onSave }: NoteEditorProps) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null) {
    return (
      <button
        type="button"
        className={styles.textAction}
        aria-label={`${note ? "Edit" : "Add"} note on ${subject}`}
        onClick={() => setDraft(note ?? "")}
      >
        {note ? "EDIT NOTE" : "+ NOTE"}
      </button>
    );
  }
  return (
    <div className={styles.noteEditor}>
      <Textarea
        label={`Note on ${subject}`}
        rows={2}
        value={draft}
        onValueChange={setDraft}
        maxLength={600}
      />
      <div className={styles.rowActions}>
        <Button variant="text" onClick={() => setDraft(null)}>
          CANCEL
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            onSave(draft.trim());
            setDraft(null);
          }}
        >
          {draft.trim() === "" && note ? "REMOVE NOTE" : "SAVE NOTE"}
        </Button>
      </div>
    </div>
  );
}
