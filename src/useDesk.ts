/** What every charge row needs, shared by all the screens: the desk's data, the way to send an edit, and the way to open a charge. */
import { createContext, useContext } from "react";
import type { Sender } from "./Answer.tsx";
import type { Charge, MoneyFile } from "./lib/moneyTypes.ts";
import type { Money } from "./lib/snapshot.ts";
import type { ListedCharge } from "./lib/chargeIndex.ts";
import type { Review } from "./useReview.ts";

export interface Desk {
  data?: Money; file?: MoneyFile; send: Sender; can: boolean; review: Review;
  accepts?: string[];   // what this desk takes, so a screen offers only that
  /** The charge behind a listed row, or null when it cannot be told for certain. */
  find: (row: ListedCharge) => Charge | null;
  openCharge: (c: Charge) => void;
}
export const DeskContext = createContext<Desk | null>(null);
export const useDesk = (): Desk | null => useContext(DeskContext);
