/* What the category picker on a charge shows. About half of charges have a category the picker does not offer, so it must never stand on
   an offered one the person did not pick: that would be one tap from misfiling the charge. Until a pick is made it shows what the charge
   has now, and Send stays off. No DOM, so node can test it. */

export type RecatPick = { bucket: string; category: string };

export interface PickerView extends RecatPick {   // "" is the placeholder: nothing offered is selected
  buckets: string[]; categories: string[];
  bucketHint: string; categoryHint: string;  // the placeholder's text, or "" when the select needs none
  canSend: boolean;
}

const nowIs = (v: string) => (v ? `Now: ${v}, pick a new one` : "None yet, pick one");

/** `now` is what the charge has; `picked` is what the person has chosen so far in this editor, null before the first touch. */
export function pickerView(choices: Record<string, string[]> | null | undefined, now: RecatPick, picked: RecatPick | null): PickerView {
  const buckets = Object.keys(choices ?? {});
  const at = picked ?? now;
  const bucket = buckets.includes(at.bucket) ? at.bucket : "";
  const categories = choices?.[bucket] ?? [];
  const category = categories.includes(at.category) ? at.category : "";
  return {
    bucket, category, buckets, categories,
    bucketHint: bucket ? "" : nowIs(now.bucket),
    categoryHint: category ? "" : !bucket ? "Pick a bucket first" : bucket === now.bucket && !categories.includes(now.category) ? nowIs(now.category) : "Pick a category",
    canSend: category !== "" && !(bucket === now.bucket && category === now.category),
  };
}
