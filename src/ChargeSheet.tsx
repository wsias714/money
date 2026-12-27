/** A charge opened from a list, over whatever screen it was on: the same page Spending has, so closing it lands where he was. */
import { Sheet } from "./Chrome.tsx";
import type { Go } from "./Chrome.tsx";
import type { Charge } from "./lib/moneyTypes.ts";
import { ChargePage } from "./MoneyDrill.tsx";
import { useDesk } from "./useDesk.ts";
import { shopName } from "./lib/shopName.ts";

export function ChargeSheet({ c, vendorPage, onClose, go }: { c: Charge; vendorPage: boolean; onClose: () => void; go: (g: Go) => void }) {
  const desk = useDesk();
  if (!desk?.data) return null;
  return <Sheet title={shopName(c.v).name} onClose={onClose}>
    <ChargePage c={c} data={desk.data} send={desk.send} can={desk.can} onSaved={onClose} vendor={vendorPage ? () => { onClose(); go({ tab: "spending", vendor: c.v }); } : undefined} />
  </Sheet>;
}
