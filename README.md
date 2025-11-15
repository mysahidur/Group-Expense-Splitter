# Group Expense Splitter

A tiny, client‑side web app to split group expenses and suggest who pays whom to settle up.

## Features

- Add expenses with person, amount, and a note
- Automatic per-person equal share calculation
- Summary of who should give or receive
- Settlement suggestions that pair people to minimize transfers
- Local-only: data is saved to your browser's localStorage

## How to use

1. Open `index.html` in your browser.
2. Add each expense with the spender's name and amount.
3. See the per-person summary and settlement suggestions update instantly.
4. Use “Clear all” to wipe the current list. “Add sample data” fills a small demo.

## Notes

- Amounts are handled in cents to avoid floating-point rounding issues. Displayed values are rounded to 2 decimals.
- Settlement uses a simple greedy algorithm that typically yields a minimal or near‑minimal number of transfers.
- Everything runs locally in your browser; no data leaves your device.