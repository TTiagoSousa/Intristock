v3.5.0 — Workflows: apps, step testing and agenda

### Features
- **workflows**: the «Add step» panel lists the apps first (Company, Projects, GitHub, AI), each opening its triggers and actions, then the general triggers and the flow steps; search looks in everything
- **workflows**: the canvas uses React Flow (drag from a port to connect, named ports, error port, zoom and minimap)
- **workflows**: «Test step» runs one step with the data of the steps before it; a writing step only shows what it would do unless you run it for real
- **workflows**: runs can be retried from the failed step, run again from the trigger or resumed from a «Wait»
- **workflows**: Schedule page with what runs next and when, and four templates (overdue invoices, payments this month, time tracking to settle, GitHub issues to tasks)
- **workflows**: a new workflow starts with the manual trigger; the trigger list is grouped by app

### Fixes
- **workflows**: the AI steps only show up when the Anthropic key is set in Settings → APIs

### Notes
- No migrations.
