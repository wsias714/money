import { test } from "node:test";
import assert from "node:assert/strict";
import { pickerView } from "./recatPicker.ts";

const choices = { Personal: ["Books", "Garden", "Toys"], Rental: ["Repairs", "Supplies"] };

test("a category the picker does not offer is shown as what it is now, and cannot be sent", () => {
  const v = pickerView(choices, { bucket: "Personal", category: "Old name" }, null);
  assert.equal(v.bucket, "Personal");
  assert.equal(v.category, "");
  assert.equal(v.categoryHint, "Now: Old name, pick a new one");
  assert.equal(v.canSend, false);
  assert.equal(pickerView(choices, { bucket: "Personal", category: "" }, null).categoryHint, "None yet, pick one");
});

test("an offered category starts selected, and sends only once it changes", () => {
  const now = { bucket: "Personal", category: "Garden" };
  const v = pickerView(choices, now, null);
  assert.equal(v.category, "Garden");
  assert.equal(v.categoryHint, "");
  assert.equal(v.canSend, false);
  assert.equal(pickerView(choices, now, { bucket: "Personal", category: "Garden" }).canSend, false);
  assert.equal(pickerView(choices, now, { bucket: "Personal", category: "Books" }).canSend, true);
});

test("changing the bucket starts on Pick a category, not the first one", () => {
  const now = { bucket: "Personal", category: "Garden" };
  const v = pickerView(choices, now, { bucket: "Rental", category: "" });
  assert.equal(v.category, "");
  assert.equal(v.categoryHint, "Pick a category");
  assert.equal(v.canSend, false);
  assert.equal(pickerView(choices, now, { bucket: "Rental", category: "Supplies" }).canSend, true);
  assert.equal(pickerView(choices, now, { bucket: "Personal", category: "" }).categoryHint, "Pick a category");   // and back again
});

test("a bucket the picker does not offer is not swapped for the first one", () => {
  const v = pickerView(choices, { bucket: "Other", category: "Garden" }, null);
  assert.deepEqual([v.bucket, v.category, v.bucketHint, v.categoryHint, v.canSend], ["", "", "Now: Other, pick a new one", "Pick a bucket first", false]);
});

test("no choices from the desk: nothing to send", () => {
  assert.equal(pickerView(null, { bucket: "Personal", category: "Garden" }, { bucket: "Personal", category: "Books" }).canSend, false);
});
