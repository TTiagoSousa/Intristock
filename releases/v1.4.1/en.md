v1.4.1 — Audit fixes

### Fixes
- **backend**: protect personal data columns and lead settings, stop double goods sales and savings bypass, fix lead callback notices, speed up summaries and rates, paginate personal registers, upgrade vulnerable deps and drop the legacy employee modules
- **frontend**: keep the payment draft, pause polling in hidden tabs, keep lists on network errors, show date-only values in UTC, confirm deletes and discarding edits, improve accessibility and split translations and area chunks
- **portfolios**: the broker choices list only counts what is shown since the connection's "View from" date
- **deploy**: signed releases (the VM gets the release key on install), a warning when the backup is more than 26 h old, `intristock-restore`, the off-site config copy encrypted with `BACKUP_COPY_PASSPHRASE_FILE`, disk space checks and a memory limit for the backend
