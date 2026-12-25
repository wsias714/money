# Money app

Standalone phone app (React + Vite PWA, GitHub Pages at /money/). Code only: never commit figures, account names, or NCPT transaction text.
The figures arrive as `money.json` from the CFO desk (`~/Projects/tiller-cashflow`, published by Bench to the Dropbox app folder); the file
format is `src/lib/moneyTypes.ts`. Run `npm run check` before pushing. User-facing text says "the desk", never "Bench".
Design (owner, 12-25): the phone is for tracking. Important things up front, detail on tap. Planning changes are simple dials.
Heavy typing (W-2, pay stubs) stays off the phone: the file goes to Claude, which fills it in.
