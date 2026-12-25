import test from "node:test";
import assert from "node:assert/strict";
import { planView, resolveGo } from "./goTo.ts";

test("the views that moved to Assets still open from an old link; the rest go where they say", () => {
  assert.deepEqual(resolveGo({ tab: "plan", sub: "mix" }), { tab: "assets", view: "mix" });
  assert.deepEqual(resolveGo({ tab: "plan", sub: "nw" }), { tab: "assets", view: "proj" });
  assert.deepEqual(resolveGo({ tab: "plan", sub: "out" }), { tab: "plan", sub: "out" });
  assert.deepEqual(resolveGo({ tab: "spending", cat: "Food" }), { tab: "spending", cat: "Food" });
});

test("Plan opens on what was asked, then the last view, then Outlook", () => {
  assert.deepEqual([planView("tax", "bal"), planView(undefined, "bal"), planView(undefined, null), planView(undefined, "nw")], ["tax", "bal", "out", "out"]);
});
