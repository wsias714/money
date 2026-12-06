# Money app

Standalone phone app (React + Vite PWA, GitHub Pages at /money/). Code only: never commit figures, account names, or NCPT transaction text.
The figures arrive as `money.json` from the CFO desk (`~/Projects/tiller-cashflow`, published by Bench to the Dropbox app folder); the file
format is `src/lib/moneyTypes.ts`. Run `npm run check` before pushing. User-facing text says "the desk", never "Bench".
