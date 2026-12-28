v3.4.0 — Workflows like MyHomeLab

### Features
- **workflows**: new editor with a searchable step picker, undo/redo, arrange, simulate (all or with data), export/import, run with data, minimap and zoom
- **workflows**: triggers at set times, every X time, called by another workflow, when a workflow fails and when a task enters a column
- **workflows**: flow steps If, Switch, Filter, For each, Merge, Set, Wait (survives restarts), Stop and Run another workflow, with retries and timeouts per step
- **workflows**: company steps (notify, log, payments, invoices, stock, time tracking, upcoming payments, draft payment), more project steps and the GitHub actions (issues, PRs, comments, Actions)
- **workflows**: quick AI steps (write, classify, extract) with a Claude key in Settings → APIs

### Notes
- The migration only adds columns and indexes to the workflow tables.
