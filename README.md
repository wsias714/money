# Money

Wade and Julie's household money app: an installable phone app (own name, icon and home-screen entry) with Overview, Spending, Invest, Plan and
Activity screens. It is its own app, not a Bench page.

- **Open:** https://wsias714.github.io/money/ (Add to Home Screen to install)
- **Data:** the figures come from the CFO desk (`tiller-cashflow`, which builds `money.json`; Bench publishes it) through the private Dropbox
  app folder. This repo is code only, never data. The app reads `money.json` and sends plan edits, recategorizations and notes as small files under
  `/inbox/`; the desk checks and applies them. A note (Activity > Notes: donation receipt, AWT mileage, repair receipt) carries up to four photos,
  shrunk on the phone and uploaded to `/inbox/files/` first; Bench files them in Dropbox and the desk keeps the ledger. No photo or note text is ever in this repo.
- **Build and test:** `npm install`, `npm run check` (tests, then the production build). Deploys to GitHub Pages on every push to `main`
  (`DROPBOX_APP_KEY` is a repository variable).
- **Where the logic lives:** what counts as income, spending and tax is defined once, in `tiller-cashflow/config/finance.json`
  (see `obligations/reference/tiller.md`). Nothing in this app defines a figure.
