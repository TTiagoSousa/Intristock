v3.2.0 — Company software, projects and accounting

### Features
- **software**: Software module: each app or site with its parts, labels, owner, payments and its own financial summary
- **projects**: project boards (columns, tasks, cycles, modules) with admin, member and viewer roles, optionally pinned to the dashboard
- **workflows**: company workflows with roles, parallel runs and GitHub triggers (a new issue or PR becomes a task in a project column)
- **github**: one read-only key per repository, issues synced into the software page
- **invoices**: payable and receivable invoices with lines and taxes, partial payments, ageing and «Settles invoices» in the payment form
- **payments**: recurring payments (in upcoming payments and the monthly forecast) and budgets with warnings at 80% and 100%
- **company**: period lock, change log, documents on suppliers, assets and the company, CSV exports and a group view for parent companies
- **stock**: production (consumes stock and machine hours, creates the item at cost), FIFO as a per-company option, machine hours and the depreciation schedule on each asset
- **interface**: company modules sit directly in the side menu

### Notes
- Several migrations, all additive. Payments between group companies are recognised by the supplier's name.
