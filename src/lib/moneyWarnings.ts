/** Staleness and publish warnings for every Money tab. Pure so date rules stay easy to check. */
export function moneyWarnings(input: {
  fileProblem?: string;
  builtAt?: string;
  dataThrough?: string;
}, now = new Date()): string[] {
  const messages: string[] = [];
  const fileProblem = input.fileProblem?.trim() ?? "";
  if (fileProblem) messages.push(fileProblem);

  const builtAt = input.builtAt ? Date.parse(input.builtAt) : Number.NaN;
  const rebuiltWarning = /desk has not rebuilt/i.test(fileProblem);
  if (!rebuiltWarning && Number.isFinite(builtAt) && now.getTime() - builtAt > 36 * 60 * 60 * 1000) {
    messages.push(`The desk has not updated these figures since ${new Date(builtAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}. Check that the computer is on and syncing.`);
  }

  const through = input.dataThrough ? Date.parse(`${input.dataThrough.slice(0, 10)}T00:00:00Z`) : Number.NaN;
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const daysOld = Number.isFinite(through) ? Math.floor((today - through) / 86_400_000) : 0;
  if (daysOld > 4) messages.push(`The newest transaction is ${daysOld} days old. A bank connection may need signing in again.`);
  return messages;
}
