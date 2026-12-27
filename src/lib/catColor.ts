/** One colour per category, the same on every screen and in every period. Orange and red are not in the palette: they mean "over" and
 *  "act". The classes k0..k11 and kx (grey, for "Other" and "Money back") are in theme.css. No DOM. */
const FIXED: Record<string, number> = {
  Mortgage: 0, "Home upgrades and help": 1, House: 2, Groceries: 3, Clothing: 4, "Learning and hobbies": 5, Car: 6, "Nanny Payment": 7,
  "Eating out": 8, "Premium food": 9, "Gifts and giving": 10, General: 11, "Travel and experiences": 6, Entertainment: 2, "Fitness and health": 3,
  "Gadgets and things": 9, Special: 10, Pets: 7, Food: 8, Needs: 6,
  Property: 0, Investments: 1, "Retirement and HSA": 2, Cash: 3,
};

export function catClass(name: string): string {
  if (name === "Other" || name === "Money back") return "kx";
  const known = FIXED[name];
  if (known !== undefined) return `k${known}`;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `k${h % 12}`;
}
