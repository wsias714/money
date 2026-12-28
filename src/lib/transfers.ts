/** Money moving between the household's own accounts: card payments, transfers, investment moves. Noise among charges, so it is kept
 *  apart. By the sheet's category name; no DOM, so node can test it. */
const NAMES = new Set(["transfer", "transfers", "hide from budgets & trends", "credit card payment", "investment", "investments", "ignore"]);
export const isTransfer = (category: string | undefined): boolean => NAMES.has((category ?? "").trim().toLowerCase());
