// Contract for money.json (built in tiller-cashflow src/phone_export.py, copied to the private Dropbox
// folder by Bench, read here) and for the editable plan state. Version 1. Never put real figures in
// tests or fixtures: every sample is made up.
//
// Rules the exporter keeps: named fields only (no pass-through), no NCPT transaction text and no patient
// list (NCPT shows as totals), account labels are kinds ("Taxable", "401(k)") not names or numbers, no model text.

export type Layer = 'need' | 'up' | 'rich' | 'fun';
export type LineKind = 'habit' | 'health' | 'memory' | 'time';

/** One full month of the household waterfall: where the gross came from, tax, spending, what was left. `lump` = a month whose pay ran well above a regular one: a bonus, or a third paycheck (`paychecks` = 3, a biweekly payroll's two extra months). */
export interface MonthRow { month: string; gross: number; wages: number; ncpt: number; awt: number; taxes: number; spend: number; needs?: number; choices?: number; left: number; lump: boolean; paychecks?: number }
/** A vendor's spending: 12-month total and 3-month monthly average; `series` (overall list only) is the 12 full months, oldest first. Totals only, never the charges. */
export interface VendorTotal { name: string; n12: number; n3: number; series?: number[] }
/** One charge behind the totals: date, amount (positive = money out), cleaned vendor name, spending-line key ("needs" = not one of the ten lines). Newest first. */
export interface Charge { s?: string; d: string; a: number; v: string; k: string; i?: string; b?: string; c?: string; m?: string; r?: number; rd?: string; w?: string }   // w: who a Zelle payment went to; r, rd: how much of it was refunded and when (a is what is left); a below 0 is a credit with no charge; i: the row's opaque id, b: bucket, c: ledger category, m: what an Amazon order was (absent in an older file)
export interface SpendLine {
  merchants?: VendorTotal[];   // this line's top vendors, largest first (absent in an older file)
  series?: number[];      // the 12 full months, oldest first (absent in an older file)
  cats?: string[];        // the bank categories this line counts, to match its recent charges
  key: string;            // stable id, e.g. "clothing"
  name: string;           // "Clothing"
  layer: Layer;           // need lines are not scored; up, rich, fun are
  kind: LineKind;
  n12: number;            // last 12 full months, total
  n3: number;             // last 3 full months, monthly average
  n30: number;            // last 30 days, total
  usual30: number;        // mean of the six prior 30-day periods (money_pack.spend_vs_baseline)
}

export interface TrendRow { name: string; d30: number; m3: number; m12: number; usual30: number; flag: boolean }
export interface FlowBreakdown { gross: number; taxes: number; pretax_savings: number | null; health?: number; invest?: number; needs: number; discretionary: number; left: number;
  principal?: number; employer?: number; rate?: number }   // 12-09: principal (neutral, out of left), employer 401(k)/HSA deposits, and the headline rate (a fraction)
/** The Invest tab. Accounts are by kind only (no names); checks are the desk's alerts with account names swapped for kinds.
 *  The detail fields (accounts onward) are absent in an older file. */
/** One holding in an account (12-20). `gain` is the price move since `since` (the first reading in holdings history; it starts 2026-02-22, so until a year of history
 *  exists it is "since February"); `cost` is the cost basis where the broker gives one; `earns` what it paid in the last 12 full months; `er` the expense ratio, percent. */
export interface InvHolding { fund: string; sym: string; cls: string; value: number; cost: number | null; er: number | null; earns: number | null; gain: number | null; base?: number | null; since: string }
/** One investment account (by kind, never a name). 12-20: `prior` is its balance a year ago; `added` is money put in net of withdrawals and `market` the rest of the change
 *  (dividends included); both are null, with `why`, where the bank feed or ledger is not complete. `series` is 13 month-end values, `by_month` the 12 months of `added`. */
export interface InvAccount { kind: string; n: number; of: number; value: number; days_old: number; stale: boolean; statement: boolean; cash_pct: number;
  prior?: number | null; added?: number | null; market?: number | null; why?: string; earns?: number | null; series?: (number | null)[]; by_month?: number[]; holdings?: InvHolding[];
  /** 12-20: valued by the desk each day from the units held and public fund prices (an account with no bank feed); `price_date` is the newest close it used. */
  tracked?: boolean; price_date?: string;
  title?: string;   // 12-24: a recognisable name, the same as its balance-sheet line (absent in an older file)
  history?: AccountHistory }   // 12-26 (absent in an older file)
/** An account month by month, oldest first, on one set of months (YYYY-MM, through this month): its month-end value, and the money put in and taken out (both
 *  positive). null = no record of that month, which is never the same as zero. `from`: the first month of the deposit record, absent when there is none;
 *  `opened`: the record starts when the account did. `employer`: of `in`, what the employer paid. `note` and `fill`: what is missing and what would fill it. */
export interface AccountHistory { months: string[]; value: (number | null)[]; in: (number | null)[]; out: (number | null)[]; employer?: (number | null)[];
  from?: string; opened?: boolean; note?: string; fill?: string }
/** What moved: a fund's price move or money added to an account, over the last 90 days (`d90`) or since the first holdings reading (`m12`). `inv` indexes `accounts`. */
export interface InvMove { k: "market" | "added"; label: string; amt: number; pct?: number | null; sym?: string; inv?: number }
export interface Investments {
  total: number; change_12m: number; change_pct: number; tax_advantaged_ytd: number; dividends_ytd: number; trend_labels: string[]; trend: number[];
  moves?: { d90: InvMove[]; m12: InvMove[]; since: string; from90: string };
  accounts?: InvAccount[];
  funds?: { fund: string; asset_class: string; value: number; pct: number; gain: number | null }[];
  managers?: { name: string; value: number; pct: number }[];
  checks?: { level: string; kind: string; text: string }[];
  groups?: { name: string; value: number; pct: number }[];
  fees_year?: number; fees_covered_pct?: number; idle_cash?: number; as_of?: string;
}
export type TaxKind = 'taxable' | 'deferred' | 'free' | 'kids';
/** What the portfolio paid out (dividends, fund interest, capital-gain distributions), by how it is taxed. Mostly reinvested where it is paid, so it is shown apart from household income. */
/** The savings rate in full (desk src/savings_review.py), 12-08. */
export interface SrLine { k: string; label: string; amt: number; kind: string; note?: string }
export interface SrRate { num: number; den: number; rate: number }
export interface SrRates { total: SrRate; aftertax: SrRate; spendable: SrRate; spend_total: number; tax_total: number; spend_aftertax: number; spend_spendable: number }   // total (12-09): the headline, saved of total compensation before tax
export interface SpendWindow { from: string; to: string; rows: { name: string; a: number; rows: WindowRow[] }[] }
export interface WindowRow { d: string; a: number; v: string; i?: string }   // i: the same id as spend.charges[].i (12-25; absent in an older file)
export interface SavingsReview {
  basis: string; months: string[]; statement: SrLine[]; total_pay?: SrLine[]; bridge: { label: string; amt: number; kind: string; note?: string }[];
  cash: { take_home: number; cash_out: number; cash_left: number; business: number; adjust: number; other: number; kept: number; note: string };
  measures: { t12: SrRates; typical: SrRates; typical_months: number };
  monthly: { month: string; gross: number; kept: number; pretax: number; invest: number; spendable: number; spend: number; employer: number; principal: number; taxes: number; saved: number; den: number; rate: number; lump: boolean; ltip_award?: number; collected?: number }[];
  match: number; employer: number; ltip_award?: number; principal: number; oneoffs: { month: string; label: string; amt: number; note: string }[];
  composition?: { needs: SrPart[]; disc: SrPart[]; rows?: SplitRow[]; d30?: SpendWindow; months?: { year: number; current: SpendWindow[]; prior: SpendWindow[] } };
  money_in?: { from: string; to: string; month: string; deposits: { name: string; a: number; rows?: WindowRow[] }[]; monthly: { name: string; a: number }[] };
  saved_parts?: { label: string; amt: number; kind: string; note?: string }[];
  // 12-09: saved walked to the real change in net worth, and net worth by account group (labels only)
  tie_out?: { from: string; to: string; change: number; gap: number; groups: { name: string; open: number; close: number; change: number }[]; walk: { label: string; amt: number; kind: string; note?: string }[] } | null;
}
/** A payment (or a statement adjustment, c = "adjustment") behind a split row that the charge list does not carry. */
export interface SplitRow { d: string; a: number; v: string; c: string; s: string; i?: string }
export interface SrPart { name: string; m12: number; m3: number; t12: number; t3: number }
export interface InvestmentIncome {
  basis: string; last_month: string; ytd: number;
  months: ({ month: string } & Record<TaxKind, number>)[];   // the last 12 full months, actual
  next: ({ month: string } & Record<TaxKind, number>)[];     // this month and the 11 after: the same month a year earlier repeats
  t12: Record<TaxKind | 'all', number>; next12: Record<TaxKind | 'all', number>;
  accounts: { kind: string; n: number; of: number; tax: TaxKind; value: number; t12: number; next12: number; yield: number; series: number[] }[];
  funds: { fund: string; tax: TaxKind; t12: number; series: number[] }[];
  tax_plan?: { assumed: number; taxable_t12: number };
}
export interface NoteItem { id: string; nkind: string; bucket: string; date: string; text: string; amount: number | null; miles: number | null; photos: number }
export interface Insight { id: string; tone: 'info' | 'watch' | 'good'; text: string; title?: string; go_tab?: string; go_sub?: string; go_cat?: string }
/** A bill that recurs, found from the ledger. Nothing tracks whether it was paid (all autopay). */
// A recurring bill or subscription found from the ledger. kind, avg (the 12-month average charge), n (charges seen) and vendor (the vendor-page name) came 12-09;
// `amount` is the next charge, or the 12-month average for a bill that varies.
export interface RecurringBill { name: string; amount: number; cadence: "weekly" | "biweekly" | "monthly" | "quarterly" | "semiannual" | "yearly"; last: string; next: string; per_month: number; varies?: boolean;
  kind?: string; avg?: number; n?: number; vendor?: string;
  cancelled?: string; after_cancel?: boolean }   // 12-27: the day he said it was cancelled; a charge came after that day
export interface Bill { date: string; name: string; amount: number; kind: string }
export interface Arrival { month: string; kind: 'Bonus' | 'LTIP' | 'Other' | 'Gift'; gross: number; net: number }
/** The year-end priority list (12-24, desk src/deferral_list.py). `state`: do = act before `due`, optional = Wade's call, later = a later
 *  deadline, done = nothing left. `already`/`remaining` against `limit`; `move` = what to put in now, `from` = where it comes from. */
export interface DeferralRow { id: string; account: string; state: "do" | "optional" | "later" | "done"; due: string; due_note?: string;
  limit?: number; already?: number; remaining?: number; move?: number; from?: string; action?: string; worth?: string; unsure?: string;
  sent?: string; refused?: boolean }   // 12-25: YYYY-MM-DD, the day the owner ticked it as sent on the phone
  // refused is set here, never by the desk: the desk did not take a tick sent from this phone
type CashLine = { label: string; amount: number };
export interface DeferralList { year: number; as_of: string; note?: string; rows: DeferralRow[]; cash?: { have: CashLine[]; hold: CashLine[]; put: CashLine[] } }
/** `due` (12-20): the day the year's room closes (YYYY-MM-DD): Dec 31 for payroll deferrals, the next April 15 for an IRA or an HSA. Absent in an older file. */
export interface TaxRoomRow { id: string; label: string; limit: number; planned: number; note: string; due?: string }
export interface TaxThreshold { id: string; label: string; at: number; now: number; gap: number; note: string }
export interface TaxWhatIf { extra: number; tax: number; rate: number; watch: string }
export interface TaxAssumption { id: string; label: string; value: string; basis: string; status: "ok" | "refresh" | "watch" }
export interface TaxOptions {
  charity: { amount: number; floor: number; deductible: number; gift_10k_saves: number; note: string };
  gains?: { amount: number; per_10k: number };    // absent in a file from before 12-09 evening
  backdoor_wade: boolean; backdoor_julie: boolean;
}
export interface TaxTrackerSide { tax: number; needed: number; covered: number; cushion: number; basis: string; withholding: number; payments: number;
  installments: { due: string; required: number; paid: number; status: string; short: number }[] }
export interface TaxTrackerEntry { id: string; who?: string; as_of?: string; date?: string; jurisdiction?: string; tax_year?: number; amount?: number }
export interface TaxTracker {
  year: number; fed: TaxTrackerSide; ca: TaxTrackerSide; income_tax: number; ninety_pct: number; covered: number; cushion: number;
  owe_by_april: number; estimate_due: number; basis: string;
  sources: Record<"wade" | "julie", { fed: number; ca: number; source: string; basis: string }>;
  actions: { ncpt_fed_room: number; ncpt_cap: number; ncpt_planned: number; bonus_available: boolean; no_payment_needed: boolean; april_refund?: number; april_balance_due: number;
    entries: TaxTrackerEntry[]; stubs: Record<"wade" | "julie", { fed?: number; ca?: number; source: string; as_of?: string; id?: string; remaining_paychecks?: number; bonus_fed?: number; bonus_ca?: number; period_estimated?: boolean }> };
  awt?: { taxable_net: number; fed_rate: number; ca_rate: number; fed_added: number; ca_added: number; llc_tax: number; llc_next_due: string };
}
export interface AllocClass { name: string; value: number; group?: string }
export interface AllocAccount { id: string; label: string; kind: string; value: number; cash_pct: number }
export interface ForecastMonth { month: string; cash: number; invested: number | null; net_worth: number; net_flow: number }
export interface Business { name: string; net_cash_flow_12m: number; ytd_net: number }
export interface AwtPhoneRow { d: string; v: string; a: number; i?: string }   // i: the row's id, as spend.charges[].i; absent on rent in and adjustments
export interface AwtPhoneCategory { amount: number; rows: AwtPhoneRow[] }
export interface AwtPhoneMonth { month: string; income: number; expenses: number; net: number; net_rows: AwtPhoneRow[] }
export interface AwtPhoneYear { year: number; income: number; expenses: number; net: number; categories: Record<string, AwtPhoneCategory>; months: AwtPhoneMonth[] }
export interface CapitalPhoneItem { name: string; date: string; cost: number; years: number; monthly: number; yearly: number }
export interface PayGrowthYear { year: number; salary: number; bonus: number; ltip: number; total: number; change: number | null; paid: boolean }

// Project money plans (the desk's files, view only here). Bench works out `remaining` and `late`; the app only adds.
export interface ProjectLine { n?: number; label: string; date: string; amount: number; in: boolean; state: "estimate" | "quoted" | "paid";
  low?: number; high?: number; earliest?: string; latest?: string; remaining: number; late: boolean;
  done?: boolean; paid?: number; by?: PlanCharge[];   // added 12-28: finished, what has been paid on it, and the charges that did
  keep?: boolean }   // 12-24: a transfer into an account of the household's own (IRA, a child's account): out of cash, not spent
/** A bank charge counted on a plan. `auto`: the desk matched it by amount or name; `haiku`: the desk's daily pass marked it; otherwise it was said on the phone. */
export interface PlanCharge { i: string; d: string; v: string; a: number; auto?: boolean; haiku?: boolean }
export interface ProjectPlan { id: string; project: string; name: string; class: "home" | "travel" | "awt" | "other"; status: "idea" | "active" | "done" | "dropped";
  spend_key?: string;   // the group or project whose tagged charges count against this plan
  other?: PlanCharge[]; extra?: number;   // tagged to the project but no planned payment; `extra` is what no contingency absorbed
  paid: number; received: number; unscheduled: number; updated_at: string; token?: string; sent?: boolean /* set here, never by the desk: a status sent from this phone and not in the file yet */; estimate?: { low?: number; likely?: number; high?: number }; lines: ProjectLine[] }

export interface SheetRule { category: string; match?: string; from?: string; bank?: string; min?: string; max?: string; sign?: string }

export interface MoneyFile {
  project_plans?: ProjectPlan[];         // added 12-12; absent in an older file
  project_plan_warnings?: string[];
  // added 12-27: what other households spend (published averages, a year), for the budget sliders; `key` is a spending line, "" a group of needs
  benchmarks?: { year: number; source: string; size_label: string; top_label: string; rows: { key: string; name: string; size: number; top: number; what?: string }[] };
  // added 12-27: what the forecast assumes the practice and the rental bring in, totals only
  income_basis?: { ncpt?: { year: string; source: string; revenue: number; expenses: number; wages: number; retirement: number }[];
    awt?: { month: string; rent: number; operating: number; llc_tax: number; interest: number; property_tax: number; net: number } };
  rental_books?: { years: AwtPhoneYear[] };
  capital_items?: { items: CapitalPhoneItem[] };
  pay_growth?: { years: PayGrowthYear[] };
  v: 1;
  built_at: string;          // ISO
  data_through: string;      // YYYY-MM-DD, the newest bank row
  floor: number;             // cash floor the dashboard holds
  ceiling: number;
  cash_now: number;
  income: {
    take_monthly: number;    // regular after-tax pay per month, no bonus or LTIP
    arrivals: Arrival[];     // next 24 months, from the forecast drivers
    match_january: number;   // 401(k) match invested each January
  };
  year: {                    // the plan year (next calendar year, or this one until it ends)
    label: string; income_net: number; lump_net?: number; usual_spend: number; saved_base: number; rate_base: number;
    // 12-09: the plan year on the headline basis (the desk's src/phone_export.py): a regular year of total compensation (before tax, principal neutral), the saving that happens
    // on its own (401(k) and HSA from pay, employer deposits, reinvested taxable income) and the mortgage principal held neutral. Absent in an older file.
    comp_regular?: number; auto_saved?: number; principal_neutral?: number;
    // 12-20: the whole year, every dollar in the year it is paid (bonus and LTIP included). With it, the fields above are whole-year figures,
    // nothing of the month in progress is added, and no one-off pay is set aside.
    parts?: { salary: number; bonus: number; ltip: number; ncpt: number; awt: number; invest: number; employer: number; taxes: number; health: number; ncpt_source: string; ncpt_plan_from?: string };
  };
  next_year?: MoneyFile["year"];          // the year after, on the same basis, for the Plan screen's year switch; absent in an older file
  tax: { marginal_rate: number; estimated_year: number; room: TaxRoomRow[];
    // added 12-09 (the desk's src/tax_levers.py): thresholds, what extra income costs, the options and the assumptions. Absent in an older file.
    thresholds?: TaxThreshold[]; what_if?: { ordinary: TaxWhatIf[]; gain: TaxWhatIf[] }; options?: TaxOptions; assumptions?: TaxAssumption[];
    // Sales seen this year in taxable accounts (proceeds from the ledger; the gain needs the broker's report). The plan assumes no gain until one is entered.
    sales?: { year: number; count: number; proceeds: number; items: { date: string; what: string; proceeds: number }[] };
    year_end?: { year: number; income_tax: number; ninety_pct: number; covered: number; cushion: number; owe_by_april: number; estimate_due: number; basis: string };
    tracker?: TaxTracker;
    priorities?: DeferralList };
  spend: { usual_year: number; needs_12m: number; lines: SpendLine[]; merchants?: VendorTotal[]; charges?: Charge[] };
  trends: TrendRow[];
  top_line: Record<'3m' | '12m', { with_lumps: FlowBreakdown; without_lumps: FlowBreakdown }>;
  insights: Insight[];
  bills: Bill[];
  allocation: { classes: AllocClass[]; accounts: AllocAccount[]; cash_flag_pct: number; drift_flag_pts: number | null };
  forecast: { months: ForecastMonth[] };   // 24 rows, base scenario
  // Net worth for the Overview hero: the 12-month change and up to 13 month-end values (oldest first). Absent in an older file.
  // The tax documents checklist: for each tax year the folder name and which expected documents have arrived (file names only). Absent when the desk cannot see the folder.
  rules?: { key: string; bucket: string; category: string; made: string; changed: number }[];   // merchant rules made from the phone
  sheet_rules?: SheetRule[];   // the Tiller sheet's AutoCat rules, read only, in the sheet's order (the first match wins)
  sheet_rules_held?: number;   // NCPT rules the desk does not send
  tax_docs?: TaxDocs;
  // The Invest tab: totals and the last 13 month-end balances (labels are YYYY-MM). Absent in an older file.
  investments?: Investments;
  savings_review?: SavingsReview;   // absent in an older file
  investment_income?: InvestmentIncome;   // absent in an older file
  // Notes and photos the phone filed (newest 40) and what the year's notes add up to. Absent in an older file.
  notes?: { items: NoteItem[]; year: { donations: number; miles_awt: number; miles_personal: number; receipts_awt: number; receipts_personal: number; count: number; mileage_rate?: number | null; mileage_deduction_awt?: number | null; rate_confirmed?: boolean } };
  net_worth?: { change_12m: number; trend: number[] };
  balance_sheet: { now: Record<string, number>; dec_this: Record<string, number>; dec_next: Record<string, number>;
    lines?: BalanceLine[]; path?: NetWorthPath; notes?: string[];   // lines, path and notes added 12-08 (absent in an older file)
    now_month?: string; prior_month?: string };   // 12-20: the months the lines compare (YYYY-MM), a year apart
  businesses: Business[];    // NCPT and AWT totals only
  plan: PlanState;           // saved plan; the editable part
  // The rest of the month in progress: pay (the 12/31 bonus included) and spending still due. The forecast's cash and net worth
  // already start from it; the plan year's totals do not count it. Absent in an older file.
  current?: { month: string; income_net: number; spend: number; lump_net?: number };
  recurring?: RecurringBill[];   // absent in an older file
  recurring_stopped?: RecurringBill[];   // steady bills that missed their date (recently stopped or moved); absent before 12-09
  monthly?: MonthRow[];      // the last 12 full months, oldest first. Absent in an older file.
}

// m = index into forecast.months (0-23) when the item was set; ym = its calendar month. `m` shifts as the forecast rolls
// forward a month, so the month a plan item sits in is `ym` whenever it has one (items from before ym only have m).
export interface PlanItem { id: number; name: string; amt: number; m: number; on: boolean; ym?: string }

export interface Gift { name: string; amt: number; ym: string; on: boolean }
export interface PlanState {
  version: number;                     // bumped by every save; an edit based on an older one is refused
  updated_at: string;
  target: number;                      // savings-rate target, percent of after-tax income
  plans: PlanItem[];
  next_id: number;
  names: [string, string];             // the two raters, display only
  // added 12-27 (the Income screen), absent until used: a year's income figure replaced ("2027.ncpt": a year, before tax), and money in that is not pay
  income_adj?: Record<string, number>;
  gifts?: Gift[];
  ratings: Record<string, [number, number]>;   // line key -> [a, b], 0 to 5
  later: [number, number];             // security and freedom later, 0 to 5
  now: Record<string, number>;         // typed "spent now" overrides per line key; absent = from the data
  budgets: Record<string, number>;     // typed budgets per line key; absent = the fair middle
  min_save: number;                    // never save less than, percent
  lens: boolean;                       // long-term habit lens
  use: boolean;                        // feed the budgets into Spend, Overview and Outlook
  mix_targets: Record<string, number>; // asset class name -> target percent
  deferral_pct: 0 | 10 | 25 | 50;      // deferred comp what-if on bonus
  // Assumptions added 12-06. Optional: an older file or build does not carry them; see assume() in moneyEngine.ts.
  drift_pts?: number;                  // points an asset class may sit off its target before it is flagged (1-50)
  cash_pct?: number;                   // percent of an account in cash before it is flagged as idle (1-100)
  floor_pct?: number;                  // Balance never takes a line below this percent of what it is now (0-100)
  usual_pct?: number;                  // percent over or under usual before 30-day spending is called out (5-100)
  // Tax options added 12-09 (the desk's src/tax_options.py applies them to the tax estimate). Optional like the assumptions above.
  tax_charity?: number;                // giving this year that itemizes, dollars
  tax_gains?: number;                  // capital gains realized this year, dollars (default none)
  tax_bd_wade?: 0 | 1;                 // backdoor Roth IRA
  tax_bd_julie?: 0 | 1;
}

// ---- engine (src/lib/moneyEngine.ts, pure functions, no DOM) ----
export interface SimRow { month: string; cash: number; net_worth: number; plans: number; extra_spend: number;
  projects: number;   // project payments in the month
  money_in: number }  // expected project money in up to this month: never in cash
export interface YearSummary { income: number; usual: number; budget: number; planned: number; left: number; rate_base: number; rate_plans: number;
  auto: number; neutral: number; goal: number; items: number; projects: number }   // budget = income + auto - neutral - goal - usual; planned = items + projects
export interface BalanceResult { solo: [number[], number[]]; mid: number[]; share: [number, number]; income: number; short: boolean }
export interface AllocFlag { id: string; text: string }

export interface TaxDocRow { key: string; label: string; form: string; status: "received" | "waiting" | "missing"; files: string[] }
export interface TaxDocsYear { year: number; folder: string; exists: boolean; files: number; read: number; other: string[]; docs: TaxDocRow[] }
export interface TaxDocs { years: TaxDocsYear[]; choices: { key: string; label: string }[]; max_mb: number }

/** One account on the balance sheet. `line` is its name as the desk builds it for the private file (never an account number). */
export interface BalanceLine { line: string; group: string; side: "asset" | "debt"; value: number; basis: string; as_of: string; stale: boolean;
  detail?: string[]; home?: string; links?: { name: string; url: string }[];   // detail: a loan's terms; home and links: a home's id and where to read its value
  // 12-20 (the Assets screen): the value a year ago (`prior_est`: estimated, the account had no reading that far back) and 13 month-end values, what the line paid
  // in 12 months (a loan's interest over the next 12), a loan's rate, the investment account behind it (index into investments.accounts), a home's mortgage line (`rent`: a rental)
  prior?: number | null; prior_est?: boolean; series?: (number | null)[]; earns?: number | null; rate?: number | null; inv?: number; loan?: string; rent?: boolean;
  // 12-24: where the figure comes from (`method`: feed, tracked, rule, typed, pay), the assumptions behind it and how to correct it
  method?: string; source?: string; facts?: { k: string; v: string }[]; fix?: string }
/** The 10-year net worth forecast: the last 25 actual months, then 120 forecast months in three cases; the base case split by group. */
export interface NetWorthPath {
  hist_months: string[]; hist: number[]; months: string[]; start: number; owed_now?: number;
  base_groups: Record<string, number[]>;
  scenarios: { key: "cautious" | "base" | "strong"; label: string; invest: number; home: number | null; assets: number[]; debts: number[]; nw: number[] }[];
}
