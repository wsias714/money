/* Where a tap really lands. Net worth and the mix moved from Plan to Assets (12-25); the desk's insights still name the old places. */
import type { Go } from "../Chrome.tsx";

export function resolveGo(g: Go): Go {
  if (g.tab !== "plan" || (g.sub !== "mix" && g.sub !== "nw")) return g;
  return { tab: "assets", view: g.sub === "mix" ? "mix" : "proj" };
}

export type PlanView = "out" | "spend" | "tax" | "bal";
/** The Plan view to open: the one asked for, else the last one used, else Outlook. */
export const planView = (asked: string | undefined, last: string | null): PlanView =>
  ([asked, last].find((v) => v === "out" || v === "spend" || v === "tax" || v === "bal") as PlanView | undefined) ?? "out";
