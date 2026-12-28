# API

The backend is a NestJS app. In development it listens on `http://localhost:3333`; on a VM nginx serves it under `/api` (so `GET /currency` is `https://your-host/api/currency`).

## Authentication

There is no public sign-up: the admin creates the accounts (Settings → Users, `POST /user`).

- `POST /auth-user/login` with `{ email, password, rememberMe }` sets an HTTP-only session cookie (a JWT). Every other request sends it back.
- `POST /auth-user/logout` clears it; `GET /auth-user/me` returns the current user.
- The JWT strategy reads the user on every request, so a deactivated or blocked user loses the session at once. Changing or resetting a password sets `passwordChangedAt`, and tokens issued before it are refused (the user who changed it gets a new cookie).
- Login is limited to 5 attempts a minute per IP and login, and 20 per IP; an unknown login still runs a bcrypt compare, so the timing does not reveal which accounts exist.
- **Writes** (`POST`, `PATCH`, `PUT`, `DELETE`) must send a JSON or `multipart/form-data` body; multipart and body-less writes also need the `X-Requested-With` header the frontend adds to every request. Anything else gets `415`/`403` (`csrfGuardMiddleware`).
- Some routes that call paid or shared APIs have a per-user limit (`429`): goods price searches, `POST /currency/day-rates`, `GET /market/candles` and `POST /market/downloads` (also at most 5 downloads queued or running per user).

**Access** in the tables below:

| Access | Meaning |
|---|---|
| public | No session needed (`/`, `/health` and `GET /currency`, which the login page uses). |
| login | Username and password (the login route). |
| user | Any signed-in user. Personal routes only see the user's own data. |
| admin | A user with the `ADMIN` role (`UserAdminGuard`, read from the database on each request). |

Company routes (`/company/:companyId/...`) are `user` routes that also check, with `assertCompanyAccess`, that the user is the owner or a member whose role grants the permission the route needs (for example `payments.create`). The list of permissions is served by `GET /company-permissions`.

Validation errors return `400` with the field messages; a missing permission returns `403`; a record that does not exist or that the user cannot see returns `404`. Known Prisma errors are mapped by a global filter (`PrismaExceptionFilter`): a unique or foreign-key conflict is `409`, a missing record `404`.

## Routes

Grouped by backend module (`apps/backend/src/<module>`). `scripts/check-api-docs.mjs` (`npm run check`, and a blocking CI step) compares these tables with the mounted controllers.

### app

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/` | getHello | public |
| GET | `/health` | getHealth (`SELECT 1`; `503` without the database) | public |

`update.sh` calls `/health` on 127.0.0.1 after restarting the backend.

### app-setting

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/setup/status` | status | user |
| GET | `/setup/apis` | apiSettings | admin |
| GET | `/setup/apis/health` | apisHealth | admin |
| PUT | `/setup/apis` | saveApiSettings | admin |
| GET | `/setup/api-keys?kind` | list | admin |
| POST | `/setup/api-keys` | add | admin |
| POST | `/setup/api-keys/refresh?kind` | refresh | admin |
| POST | `/setup/api-keys/reorder` | reorder | admin |
| PATCH | `/setup/api-keys/:id` | update | admin |
| DELETE | `/setup/api-keys/:id` | remove | admin |

### auth-user

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/auth-user/login` | login | login |
| POST | `/auth-user/logout` | logout | user |
| GET | `/auth-user/me` | getProfile | user |

### bank-account

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/bank-account` | create | user |
| GET | `/bank-account` | findAll | user |
| GET | `/company/:companyId/bank-accounts` | findAll | user |
| POST | `/company/:companyId/bank-accounts` | create | user |
| PATCH | `/company/:companyId/bank-accounts/:id` | update | user |
| DELETE | `/company/:companyId/bank-accounts/:id` | remove | user |

### calculator

The module folder is `src/calculator-catalog` (the catalogue of calculators); the route stays `/calculator`.

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/calculator` | create | admin |
| GET | `/calculator` | findAll | user |
| GET | `/calculator/:id` | findOne | user |

### calculators

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/calculators/saved` | getSavedSimulations | user |
| DELETE | `/calculators/saved/:id` | deleteSimulation | user |
| POST | `/calculators/compound-interest` | simulateCompoundInterest | user |
| POST | `/calculators/compound-interest/save` | saveCompoundInterestSimulation | user |
| GET | `/calculators/compound-interest/saved` | getSavedCompoundInterestSimulations | user |
| DELETE | `/calculators/compound-interest/saved/:id` | deleteCompoundInterestSimulation | user |

### company-access

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/company-permissions` | catalog | user |
| GET | `/company/:companyId/access` | myAccess | user |
| GET | `/company/:companyId/roles` | findRoles | user |
| POST | `/company/:companyId/roles` | createRole | user |
| PATCH | `/company/:companyId/roles/:roleId` | updateRole | user |
| DELETE | `/company/:companyId/roles/:roleId` | deleteRole | user |
| GET | `/company/:companyId/members` | findMembers | user |
| GET | `/company/:companyId/members/:memberId` | findMember | user |
| POST | `/company/:companyId/members` | addMember (an invitation when the person has an account) | user |
| PATCH | `/company/:companyId/members/:memberId` | updateMember | user |
| DELETE | `/company/:companyId/members/:memberId` | removeMember (a member with an account also leaves the company's projects, tasks, pins and workflows, even as a project's last admin) | user |

`GET /company-permissions` is the fixed list of permissions a role can grant; the rest are per company. A member's personal data (tax number, social security, ID card, IBAN, address) only comes back to whoever has `salaries.view` or `members.manage`.

### company-audit

The company's change log (`CompanyAuditEvent`, written by `recordCompanyAudit` inside the services): who changed what and when, with `changes` = `{ field: [before, after] }` (secrets and personal identifiers are never stored). Filters, all optional: `entity` (payment, supplier, item, stock_movement, asset, bank_account, member, role, member_pay, company, module, document), `entityId`, `userId`, `from`/`to` (YYYY-MM-DD, UTC, inclusive). Needs `audit.view`; the history of one payment or supplier (`entity` + `entityId`) also passes with `payments.view` / `suppliers.view`.

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/company/:companyId/audit` | findAll (`page`, 20 each, newest first; `{ items, total, page, take, users }` — each item with `user { id, name }`, and `users` the people who appear with the same filters but the `userId`) | audit.view |
| GET | `/company/:companyId/audit/export.csv` | exportCsv (the same filters; one row per changed field — date, user, entity, entityId, action, label, field, before, after; at most 50 000 changes) | audit.view |

### company-asset

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/company/:companyId/assets` | create | user |
| PATCH | `/company/:companyId/assets/:id` | update | user |
| DELETE | `/company/:companyId/assets/:id` | delete | user |
| GET | `/company/:companyId/assets` | findAll | user |
| GET | `/company/:companyId/assets/:assetId` | findOne (the asset with the depreciation of today and `usage`: `hoursUsed` — manual + completed productions —, `usefulLifeHours`, `hoursLeft`, `usedPct`, `overLife`, `costPerHour` = (value − residual) ÷ useful life hours, `costConsumed`, `manualHours`, `productionHours`) | assets.view |
| GET | `/company/:companyId/assets/:assetId/schedule` | schedule (the depreciation schedule: `depreciable`, `annualCharge` and `rows` one per year — `months`, `opening`, `charge`, `accumulated`, `closing`, `projected`; straight line at the asset's rate, the acquisition month counts and the disposal month doesn't, stops at the residual value or the disposal) | assets.view |
| GET | `/company/:companyId/assets/:assetId/usage` | findUsage (`page`, `take`; manual hours and the ones of completed productions, with `production { id, status, outputItem }`) | assets.view |
| POST | `/company/:companyId/assets/:assetId/usage` | createUsage (`date` between the acquisition and the disposal, `hours` > 0, `note`) | assets.edit |
| PATCH | `/company/:companyId/assets/:assetId/usage/:usageId` | updateUsage (only manual hours; a production's are changed in the production, 400) | assets.edit |
| DELETE | `/company/:companyId/assets/:assetId/usage/:usageId` | deleteUsage (only manual hours) | assets.edit |

### company-item

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/company/:companyId/items` | create | user |
| POST | `/company/:companyId/items/from-plans` | createFromPlans | user |
| GET | `/company/:companyId/items/catalog/:platformId/plans` | findCatalogPlans | user |
| PATCH | `/company/:companyId/items/:id` | update | user |
| DELETE | `/company/:companyId/items/:id` | delete | user |
| GET | `/company/:companyId/items/:slug` | findBySlug | user |
| GET | `/company/:companyId/items` | findAll | user |

### company-member

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/company/:companyId/upcoming-payments` | findUpcoming | user |
| GET | `/company/:companyId/members/:memberId/pays` | findPays | user |
| POST | `/company/:companyId/members/:memberId/pays` | createPay | user |
| PATCH | `/company/:companyId/members/:memberId/pays/:payId` | updatePay | user |
| DELETE | `/company/:companyId/members/:memberId/pays/:payId` | deletePay | user |
| GET | `/company/:companyId/members/:memberId/contracts` | findContracts | user |
| POST | `/company/:companyId/members/:memberId/contracts` | createContract | user |
| PATCH | `/company/:companyId/members/:memberId/contracts/:contractId` | updateContract | user |
| DELETE | `/company/:companyId/members/:memberId/contracts/:contractId` | deleteContract | user |
| GET | `/company/:companyId/members/:memberId/documents` | findDocuments | user |
| POST | `/company/:companyId/members/:memberId/documents` | uploadDocument (multipart: `file`, optional `contractId`) | user |
| GET | `/company/:companyId/members/:memberId/documents/:documentId/download` | downloadDocument | user |
| DELETE | `/company/:companyId/members/:memberId/documents/:documentId` | deleteDocument | user |

### company-module

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/company/:companyId/modules` | activate | user |
| PATCH | `/company/:companyId/modules/:moduleId` | toggle | user |
| GET | `/company/:companyId/modules` | findAll | user |

### company-payment-document

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/company/:companyId/payments/:paymentId/documents` | upload (multipart: `file`) | user |
| GET | `/company/:companyId/payments/:paymentId/documents` | findAll | user |
| GET | `/company/:companyId/payments/:paymentId/documents/:documentId/download` | download | user |
| DELETE | `/company/:companyId/payments/:paymentId/documents/:documentId` | remove | user |

### company-document

The company's loose documents, attached to a record: `entityType` company, supplier, asset, item or invoice and its `entityId` (the record must belong to the company). Same storage and checks as the payment documents (PDF, PNG, JPG or WEBP by their magic bytes, up to 15 MB). Permission of the record's area: `<area>.view` to list and download, `<area>.create` or `<area>.edit` to upload, `<area>.delete` to delete (`settings.view` / `settings.edit` for the company's own). Uploads and deletes go to the audit log (`document`).

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/company/:companyId/documents` | findAll (`?entityType&entityId`; with `uploadedBy`) | user |
| POST | `/company/:companyId/documents` | upload (multipart: `entityType`, `entityId`, `file`) | user |
| GET | `/company/:companyId/documents/:documentId/download` | download | user |
| DELETE | `/company/:companyId/documents/:documentId` | remove | user |

### company-export

CSV downloads of the company lists (`text/csv`, attachment): UTF-8 with BOM, `;` as separator, CRLF rows, dates in ISO (`YYYY-MM-DD` for date-only fields), numbers with `.`; at most 50 000 rows (`CSV_MAX_ROWS`). Each one asks for the list's view permission. Registered before the list modules (`suppliers/:slug` would catch `suppliers/export.csv`).

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/company/:companyId/payments/export.csv` | payments (the same filters and order as `GET …/payments`; `skip`/`take` ignored; the amount, the rate and the amount in the company currency) | payments.view |
| GET | `/company/:companyId/stock/balance/export.csv` | stockBalance (`asOf` YYYY-MM-DD) | stock.view |
| GET | `/company/:companyId/stock/movements/export.csv` | stockMovements (`itemId`) | stock.view |
| GET | `/company/:companyId/assets/export.csv` | assets (with the depreciation computed on read) | assets.view |
| GET | `/company/:companyId/suppliers/export.csv` | suppliers | suppliers.view |
| GET | `/company/:companyId/time-tracking/entries/export.csv` | timeEntries (`from`, `to`, `connectionId`, `clientId`, `personId`, `status` paid|unpaid, `tz`; the price, the value and what is paid) | timesheet.view |

### company-payment

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/company/:companyId/payments` | create (`softwareId`, a software of the company, and `softwareCategory`: store_registration, domain, hosting, services, license, marketing, sale, subscription, other — only with the software; `recurringId` + `recurringPeriod` YYYY-MM register a period of a recurring payment, one payment per period — 409 if it already has one —, the month must be one of its own and the type the same; `invoices: [{ invoiceId, amount }]` settles invoices with it, «Liquida faturas», also `invoices.edit`: if an allocation fails the new payment is removed and the 400 comes back) | user |
| GET | `/company/:companyId/payments` | findAll (`q` in the reference, supplier and member; `paymentType` pay|receive|internal_transfer; `status` draft|completed|cancelled; `from`/`to` YYYY-MM-DD, inclusive; `supplierId`, `supplierGroupId`, `bankAccountId` — from or to —, `currencyId`, `softwareId`; `sort` date_desc (default)|date_asc|amount_desc|amount_asc, the amount in each payment's currency; the `total` counts the filters) | user |
| GET | `/company/:companyId/payments/monthly` | monthly (`plannedPay` = the unpaid salaries and freelance receipts, with `salaries.view` and no supplier filter, plus the unregistered periods of the active recurring payments to pay, with the supplier/group filters; a period with a completed payment — or a draft, with `includeDrafts` — is already in `pay` and does not count twice) | user |
| PATCH | `/company/:companyId/payments/:paymentId` | update (also `softwareId` and `softwareCategory`, null to clear). Completed → draft/cancelled undoes what DELETE undoes: stock, the time tracking receipt or payout (the hours become unpaid again), the payout income of whoever undoes it, their own auto-created member income, the personal expense's link; 409 if another member already confirmed it in their earnings. Back to completed re-derives only stock and assets. 400 if the stock would go negative at any date. Leaving completed also drops its invoice allocations (the invoices' paid amount and status are recomputed) | user |
| DELETE | `/company/:companyId/payments/:paymentId` | remove (a time tracking receipt or payout goes with it: the hours become unpaid again; its invoice allocations go too, and the invoices are recomputed) | user |

### company-invoice

Invoices (`CompanyInvoice`): `direction` payable (from a supplier) or receivable (to a client — clients are suppliers of the company too), the number (unique per company, direction and supplier), the issue and due dates, the currency (default the company's), `notes`, `softwareId` and the lines (`itemId` optional, `description`, `quantity`, `unitPrice`, `taxId` from the `Tax` catalogue). The totals are computed on the server: each line `quantity × unitPrice`, its tax the catalogue rate on that (the payments' `calculatePaymentTaxes`, frozen in `taxRate`). Settled by payments through allocations (`CompanyInvoicePayment`, the amount in the invoice currency; a payment can settle several invoices and an invoice can be paid by several payments, in part): only a completed payment, of the same supplier, in the matching direction (payable ↔ pay, receivable ↔ receive), in the invoice's currency or — the invoice being in the company currency — in any currency at `amount × exchangeRate`; any other combination is a 400. Neither the invoice (its total) nor the payment (its amount, all its allocations converted to the payment currency) goes over, checked under an advisory lock per payment and per invoice. `paidAmount` and `status` (draft, open, partial, paid, cancelled) follow the allocations; `overdue`/`daysOverdue` come from `dueDate` on read (open or partial only), with `outstanding` = total − paid. Writes check the period lock (`assertPeriodOpen`: the issue date, before and after; an allocation the payment's date) and record `invoice` in the change log.

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/company/:companyId/invoices` | findAll (`direction`, `status`, `supplierId`, `overdue=true`, `openOnly=true` — open or partial, also readable with `payments.create`/`payments.edit` for the payment form —, `from`/`to` issue date YYYY-MM-DD, `q` in the number, the notes and the supplier; `skip`/`take`, 10 by default; `{ items, total }`) | invoices.view |
| GET | `/company/:companyId/invoices/summary` | summary — the ageing of what is open in the company currency (other currencies through `Currency.rate`): `payable` and `receivable`, each `notDue`, `days0to30`, `days31to60`, `days61to90`, `days90plus`, `overdue`, `total`, `count`, `overdueCount` | invoices.view |
| GET | `/company/:companyId/invoices/by-payment/:paymentId` | forPayment — the invoices a payment settles and how much of each | invoices.view or payments.view |
| GET | `/company/:companyId/invoices/:invoiceId` | findOne (the lines with the item and the tax, the allocations with the payment) | invoices.view |
| POST | `/company/:companyId/invoices` | create (`status` draft or open, default open) | invoices.create |
| PATCH | `/company/:companyId/invoices/:invoiceId` | update — the number, the dates, the notes, the software and `status` draft/open always; the direction, the supplier, the currency and the lines (replaced) only without allocations (409); not a cancelled one | invoices.edit |
| POST | `/company/:companyId/invoices/:invoiceId/cancel` | cancel (409 with allocations) | invoices.edit |
| DELETE | `/company/:companyId/invoices/:invoiceId` | remove (409 with allocations) | invoices.delete |
| POST | `/company/:companyId/invoices/:invoiceId/allocations` | allocate (`{ paymentId, amount }`, in the invoice currency; an existing allocation of that payment takes the new amount) | invoices.edit |
| DELETE | `/company/:companyId/invoices/:invoiceId/allocations/:allocationId` | unallocate | invoices.edit |

### company-recurring-payment

Recurring payments (`CompanyRecurringPayment`): pay or receive `amount` (in its currency, default the company's) every `intervalMonths` months on `dayOfMonth` (the last day in short months), from `startDate` to `endDate` (optional); the supplier, the bank account, the software and its category optional; `status` active, paused or ended. The periods (`YYYY-MM`) are computed on read; registering one creates a normal `CompanyPayment` (`POST …/payments` with `recurringId` + `recurringPeriod`), once per period, under an advisory lock. Only a completed payment counts as paid; a draft or cancelled one keeps the period due (with its `draftPaymentId`) but still holds it. Deleting a recurring payment keeps its payments, without the link.

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/company/:companyId/recurring-payments` | findAll (with `nextPeriod`/`nextDate`, `lastPaidPeriod` and `paidCount`) | budgets.view |
| GET | `/company/:companyId/recurring-payments/upcoming?months` | upcoming — the unpaid periods of the active ones from 2 months back (overdue) to the end of the next `months` (1–12, default 3) | payments.view or budgets.view |
| POST | `/company/:companyId/recurring-payments` | create | budgets.manage |
| PATCH | `/company/:companyId/recurring-payments/:recurringId` | update (the payments already registered stay as they are) | budgets.manage |
| DELETE | `/company/:companyId/recurring-payments/:recurringId` | remove | budgets.manage |

### company-budget

Budgets (`CompanyBudget`): how much may be spent (`paymentType` pay) or is expected (receive) between `periodStart` and `periodEnd`, in the company currency, for everything (`scope` all) or one supplier, supplier group or software. The actual is computed on read: the completed payments of that type in the period and scope, `amount × exchangeRate`; with `usedPct`, `remaining` and `state` ok, warning (≥ 80%) or over (> 100%).

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/company/:companyId/budgets` | findAll (each with `target`, the supplier/group/software, `actual`, `paymentCount`, `usedPct`, `remaining`, `state`) | budgets.view |
| POST | `/company/:companyId/budgets` | create | budgets.manage |
| PATCH | `/company/:companyId/budgets/:budgetId` | update | budgets.manage |
| DELETE | `/company/:companyId/budgets/:budgetId` | remove | budgets.manage |

### company-project

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/projects/pinned` | pinned | user |
| GET | `/company/:companyId/projects` | findAll (the owner and `projects.manage` see every project as admin; each row has `role` and `roleSource` owner, manager or member) | user |
| POST | `/company/:companyId/projects` | create | user |
| GET | `/company/:companyId/projects/:projectId` | findOne | user |
| GET | `/company/:companyId/projects/:projectId/options` | options | user |
| PATCH | `/company/:companyId/projects/:projectId` | update | user |
| DELETE | `/company/:companyId/projects/:projectId` | remove | user |
| POST | `/company/:companyId/projects/:projectId/pin` | pin | user |
| DELETE | `/company/:companyId/projects/:projectId/pin` | unpin | user |
| POST | `/company/:companyId/projects/:projectId/members` | addMember | user |
| PATCH | `/company/:companyId/projects/:projectId/members/:memberId` | updateMember | user |
| DELETE | `/company/:companyId/projects/:projectId/members/:memberId` | removeMember (their tasks become unassigned in the same transaction, with the activity; returns `id`, `unassigned`) | user |
| POST | `/company/:companyId/projects/:projectId/states` | createState | user |
| PUT | `/company/:companyId/projects/:projectId/states/order` | reorderStates | user |
| PATCH | `/company/:companyId/projects/:projectId/states/:stateId` | updateState | user |
| DELETE | `/company/:companyId/projects/:projectId/states/:stateId` | removeState | user |
| POST | `/company/:companyId/projects/:projectId/modules` | createModule | user |
| PATCH | `/company/:companyId/projects/:projectId/modules/:moduleId` | updateModule | user |
| DELETE | `/company/:companyId/projects/:projectId/modules/:moduleId` | removeModule | user |
| POST | `/company/:companyId/projects/:projectId/cycles` | createCycle | user |
| PATCH | `/company/:companyId/projects/:projectId/cycles/:cycleId` | updateCycle | user |
| DELETE | `/company/:companyId/projects/:projectId/cycles/:cycleId` | removeCycle | user |
| GET | `/company/:companyId/projects/:projectId/tasks` | findTasks | user |
| POST | `/company/:companyId/projects/:projectId/tasks` | createTask | user |
| GET | `/company/:companyId/projects/:projectId/tasks/:taskId` | findTask | user |
| PATCH | `/company/:companyId/projects/:projectId/tasks/:taskId` | updateTask | user |
| DELETE | `/company/:companyId/projects/:projectId/tasks/:taskId` | removeTask | user |
| POST | `/company/:companyId/projects/:projectId/tasks/:taskId/comments` | addComment | user |
| PATCH | `/company/:companyId/projects/:projectId/tasks/:taskId/comments/:commentId` | updateComment | user |
| DELETE | `/company/:companyId/projects/:projectId/tasks/:taskId/comments/:commentId` | removeComment | user |
| POST | `/company/:companyId/projects/:projectId/tasks/:taskId/links` | addLink | user |
| DELETE | `/company/:companyId/projects/:projectId/tasks/:taskId/links/:linkId` | removeLink | user |
| POST | `/company/:companyId/projects/:projectId/tasks/:taskId/relations` | addRelation | user |
| DELETE | `/company/:companyId/projects/:projectId/tasks/:taskId/relations/:relationId` | removeRelation | user |

### company-stock

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/company/:companyId/stock/balance` | findBalance (`skip`, `take`, `asOf` YYYY-MM-DD inclusive; summed in SQL: `items` one per item with the unit cost and value by the company's method — moving weighted average or FIFO, `costMethod` —, `total`, `totalValue`, `asOf`) | user |
| GET | `/company/:companyId/stock/cost-method` | findCostMethod (`method` average\|fifo, today's stock value by both, `totalValueAverage`/`totalValueFifo`, and up to 20 `items` whose value changes most) | stock.view or settings.edit |
| PATCH | `/company/:companyId/stock/cost-method` | setCostMethod (`method`; revalues the stock on hand from now on — the cost of sales and productions already saved stays frozen; audit `company`) | settings.edit |
| GET | `/company/:companyId/stock/movements` | findMovements | user |
| POST | `/company/:companyId/stock/movements` | create (an outflow or negative adjustment cannot leave the stock negative at its date or any later one; checked with the item locked) | user |
| DELETE | `/company/:companyId/stock/movements/:id` | delete | user |

### company-production

A production consumes stock items (`inputs`) and machine hours (`machines`, assets with `usefulLifeHours`) and makes one stock item (`outputItemId` × `outputQuantity`). A draft changes freely; completing it writes, in one transaction with the items locked, an `out` movement per input (cost by the company's method at the production date, refused 400 if the stock is short at that date) and an `in` of the output at `unitCost` = (inputs + hours × cost per hour + `laborCost`) ÷ quantity, and freezes `totalCost`/`unitCost`. Cancelling a completed one (or deleting it) removes the movements, refused 400 if a later outflow would leave the stock negative. All dates go through `assertPeriodOpen` and every write through `recordCompanyAudit` (`production`).

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/company/:companyId/productions` | findAll (`page`, `take`, `status` draft\|completed\|cancelled, `itemId`; with `inputsCount`, `machinesCount`) | production.view |
| GET | `/company/:companyId/productions/options` | options (the active stock items and the assets with useful life hours, with `costPerHour`) | production.view |
| GET | `/company/:companyId/productions/:productionId` | findOne (with `breakdown`: the estimate of a draft — inputs with the stock available, `shortfalls`, `missingRates` — or the frozen cost of a completed one; `costMethod`) | production.view |
| POST | `/company/:companyId/productions` | create (a draft: `date`, `outputItemId`, `outputQuantity`, `inputs [{ itemId, quantity }]`, `machines [{ assetId, hours }]`, `laborCost`, `notes`) | production.create |
| PATCH | `/company/:companyId/productions/:productionId` | update (only drafts; the lists are replaced) | production.create |
| POST | `/company/:companyId/productions/:productionId/complete` | complete | production.create |
| POST | `/company/:companyId/productions/:productionId/cancel` | cancel (a completed one; undoes the movements) | production.delete |
| DELETE | `/company/:companyId/productions/:productionId` | delete (a completed one is undone first) | production.delete |

### company-supplier-group

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/company/:companyId/supplier-groups` | create | user |
| GET | `/company/:companyId/supplier-groups` | findAll | user |
| PATCH | `/company/:companyId/supplier-groups/:id` | update | user |
| DELETE | `/company/:companyId/supplier-groups/:id` | remove | user |
| PUT | `/company/:companyId/supplier-groups/:id/suppliers` | setSuppliers | user |

### company-supplier

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/company/:companyId/suppliers` | create | user |
| POST | `/company/:companyId/suppliers/from-platform` | createFromPlatform | user |
| GET | `/company/:companyId/suppliers/catalog` | findCatalog | user |
| PATCH | `/company/:companyId/suppliers/:id` | update | user |
| DELETE | `/company/:companyId/suppliers/:id` | remove | user |
| GET | `/company/:companyId/suppliers/:slug` | findBySlug | user |
| GET | `/company/:companyId/suppliers` | findAll | user |

### company

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/company` | create | user |
| GET | `/company` | findAll | user |
| PATCH | `/company/:id` | update | user |
| PATCH | `/company/:id/status` | updateStatus | user |
| PATCH | `/company/:id/lock` | updateLock | user |
| DELETE | `/company/:id` | remove | user |

- `PATCH /company/:id/lock` `{ lockedUntil: 'YYYY-MM-DD' | null }` (`settings.edit`): o fecho de períodos (`Company.lockedUntil`). Até esse dia (inclusive) nada se cria, muda ou apaga; `null` reabre tudo; um dia à frente de hoje é 400. Fica no registo de alterações (`company`, `lockedUntil`). Com um período fechado, as escritas que tocam um dia dele respondem **409** `{ code: 'PERIOD_LOCKED', message, lockedUntil }` (`assertPeriodOpen`): os pagamentos (criar, mudar — a data de antes e a de depois, também o estado —, apagar e os documentos), os movimentos de stock (criar, apagar), os ativos (criar; mudar a aquisição ou o abate/venda; apagar) e, no banco de horas, as liquidações e os payouts pelo dia do pagamento que criam (criar, mudar o dia, desfazer).
- As escritas de uma empresa gravam o registo de alterações (`CompanyAuditEvent`, ver `company-audit`): os pagamentos (na transação deles; `status` quando muda o estado), os movimentos de stock (na transação), os fornecedores, os itens, os ativos, as contas bancárias, os membros (juntar, tirar, cargo e permissões), os cargos, os salários e recibos verdes (`member_pay`), as definições e o estado da empresa, os módulos e o fecho de períodos. Os segredos e os identificadores pessoais (IBAN, NIF, Segurança Social, CC, data de nascimento, morada, telefone) nunca entram (`SKIP` em `recordCompanyAudit.ts`).

### company-group

A empresa-mãe (`Company.parentId`) e as contas consolidadas do grupo.

| Method | Path | Handler | Access |
|---|---|---|---|
| PATCH | `/company/:companyId/parent` | setParent | user |
| GET | `/company/:companyId/group` | summary | user |

- `PATCH …/parent` `{ parentId: uuid | null }`: só o dono, e a mãe também tem de ser dele (não apagada); recusa a própria empresa ou uma filial dela (ciclo, `wouldCreateCycle`). Fica no registo de alterações (`company`, `parentId`).
- `GET …/group?months&from&to` (`payments.view` na mãe): `{ currency, months, totals, companies, hiddenCount, estimatedRates }` — a mãe e as filiais diretas que quem pede pode ver (`payments.view` em cada uma; as outras contam em `hiddenCount`), cada uma com `months` (`receive`, `pay`, `net` por mês), `totals` e `excluded` (os pagamentos a outras empresas do grupo), tudo na moeda da mãe: cada pagamento concluído `amount × exchangeRate` passa da moeda da empresa para a da mãe pela cotação do dia (`CurrencyService.converter`). Os pagamentos entre empresas do grupo reconhecem-se pelo nome (o do fornecedor ou o da plataforma dele igual ao de outra empresa do grupo, sem acentos, maiúsculas nem pontuação): não há ligação na base entre um fornecedor e uma empresa.

### country

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/country/sync` | sync | admin |
| GET | `/country` | findAll | user |

### currency

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/currency` | create | admin |
| GET | `/currency` | findAll | public |
| GET | `/currency/rate` | exchangeRate | user |
| POST | `/currency/day-rates` | dayRates | user |
| POST | `/currency/update-rates` | updateRates | admin |
| POST | `/currency/sync` | sync | admin |

### cyber-threats

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/cyber-threats` | findThreats | user |

### fires

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/fires` | findFires | user |

### live-test

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/live-tests` | create | user |
| GET | `/live-tests` | findAll | user |
| GET | `/live-tests/:id` | findOne | user |
| GET | `/live-tests/:id/events` | findEvents | user |
| SSE | `/live-tests/:id/stream` | stream (server-sent events: price, new events, state) | user |
| POST | `/live-tests/:id/stop` | stop | user |
| DELETE | `/live-tests/:id` | delete | user |

The stream checks access when it opens and closes after 5 minutes; the browser's `EventSource` reconnects (through the guard again) and the first message asks it to refetch the events.

### market-data

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/market/instruments` | findInstruments | user |
| GET | `/market/instruments/facets` | findInstrumentFacets | user |
| GET | `/market/candles` | findCandles | user |
| POST | `/market/downloads` | createDownload | user |
| GET | `/market/downloads/:id` | findDownload | user |

### military-bases

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/military-bases` | findBases | user |

### module

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/module` | create | admin |
| PATCH | `/module/:id` | update | admin |
| GET | `/module/all` | findAllForAdmin | admin |
| GET | `/module` | findAll | user |

### notification

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/notifications` | findAll | user |
| POST | `/notifications/read-all` | markAllRead | user |
| POST | `/notifications/:id/read` | markRead | user |

### company-invitation

What companies ask of the current user: invitations to join, pay offers and payments to confirm. The bell's action buttons call the same routes. Notifications that need an answer carry `actionStatus` (`pending` → `accepted`/`declined`/`cancelled`/`done`).

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/invitations` | mine | user |
| POST | `/invitations/members/:id` | respondInvite (`{ accept }`) | the invited user |
| POST | `/invitations/pays/:id` | respondProposal (`{ accept, note? }`) | the member's user |
| POST | `/invitations/payments/:id` | confirmPayment (`{ source: company_payment | time_tracking, received }`) | the paid user |

### personal-debt

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/personal-debt/summary` | summarize | user |
| GET | `/personal-debt/debts` | findDebts | user |
| POST | `/personal-debt/debts` | createDebt | user |
| PATCH | `/personal-debt/debts/:debtId` | updateDebt | user |
| DELETE | `/personal-debt/debts/:debtId` | deleteDebt | user |
| GET | `/personal-debt/due` | findDue | user |
| GET | `/personal-debt/movements` | findMovements (com `page`/`take`, 1–100: `{items, total}`) | user |
| POST | `/personal-debt/movements` | createMovement | user |
| PATCH | `/personal-debt/movements/:movementId` | updateMovement | user |
| DELETE | `/personal-debt/movements/:movementId` | deleteMovement | user |

### personal-expense

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/personal-expense/summary` | summarize | user |
| GET | `/personal-expense/categories` | findCategories | user |
| POST | `/personal-expense/categories` | createCategory | user |
| POST | `/personal-expense/categories/defaults` | addDefaultCategories | user |
| PATCH | `/personal-expense/categories/:categoryId` | updateCategory | user |
| GET | `/personal-expense/item-categories` | findItemCategories | user |
| POST | `/personal-expense/item-categories` | createItemCategory | user |
| PATCH | `/personal-expense/item-categories/:categoryId` | updateItemCategory | user |
| GET | `/personal-expense/products` | findProducts (com `page`/`take`, mais `q` e `categoryId` — uuid ou `none`: `{currency, estimatedRates, items, total, counts}`) | user |
| POST | `/personal-expense/products` | createProduct | user |
| PATCH | `/personal-expense/products/:productId` | updateProduct | user |
| GET | `/personal-expense/subscriptions` | findSubscriptions | user |
| POST | `/personal-expense/subscriptions` | createSubscription | user |
| PATCH | `/personal-expense/subscriptions/:subscriptionId` | updateSubscription | user |
| DELETE | `/personal-expense/subscriptions/:subscriptionId` | deleteSubscription | user |
| POST | `/personal-expense/subscriptions/:subscriptionId/pay` | paySubscription | user |
| DELETE | `/personal-expense/subscriptions/:subscriptionId/pay/:period` | unpaySubscription | user |
| GET | `/personal-expense/expenses` | findExpenses | user |
| POST | `/personal-expense/expenses` | createExpense | user |
| PATCH | `/personal-expense/expenses/:expenseId` | updateExpense | user |
| DELETE | `/personal-expense/expenses/:expenseId` | deleteExpense | user |

### personal-income

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/personal-income/summary` | summarize | user |
| GET | `/personal-income/sources` | findSources | user |
| POST | `/personal-income/sources` | createSource | user |
| PATCH | `/personal-income/sources/:sourceId` | updateSource | user |
| DELETE | `/personal-income/sources/:sourceId` | deleteSource | user |
| GET | `/personal-income/companies` | findCompanies | user |
| GET | `/personal-income/expected` | findExpected | user |
| GET | `/personal-income/incomes` | findIncomes (com `page`/`take`, 1–100: `{items, total, received}`, os recebidos por moeda e dia) | user |
| POST | `/personal-income/incomes` | createIncome | user |
| PATCH | `/personal-income/incomes/:incomeId` | updateIncome | user |
| DELETE | `/personal-income/incomes/:incomeId` | deleteIncome | user |

### personal-portfolio

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/personal-portfolio` | findPortfolios | user |
| GET | `/personal-portfolio/summary` | summarize | user |
| POST | `/personal-portfolio` | createPortfolio | user |
| GET | `/personal-portfolio/:portfolioId` | findPortfolio | user |
| PATCH | `/personal-portfolio/:portfolioId` | updatePortfolio | user |
| DELETE | `/personal-portfolio/:portfolioId` | deletePortfolio (só um manual sem transações) | user |
| GET | `/personal-portfolio/:portfolioId/positions` | findPositions (`currencyId` opcional: cada posição traz `display` nessa moeda — o custo e o realizado às cotações de cada dia, o preço e o valor à de agora) | user |
| GET | `/personal-portfolio/:portfolioId/transactions` | findTransactions | user |
| POST | `/personal-portfolio/:portfolioId/transactions/cash` | createCashTransaction | user |
| POST | `/personal-portfolio/:portfolioId/transactions/position` | createPositionTransaction | user |
| PATCH | `/personal-portfolio/:portfolioId/transactions/:transactionId` | updateCashTransaction | user |
| DELETE | `/personal-portfolio/:portfolioId/transactions/:transactionId` | deleteCashTransaction (uma compra ou venda à mão sai com as pernas dela, o `groupId`; recusa se uma venda a seguir ficar sem o que vender) | user |
| GET | `/personal-portfolio/savings/:portfolioId` | find | user |
| PUT | `/personal-portfolio/savings/:portfolioId?dryRun` | save | user |
| DELETE | `/personal-portfolio/savings/:portfolioId` | remove | user |
| POST | `/personal-portfolio/savings/:portfolioId/periods/:periodId/reset` | resetPeriod | user |
| POST | `/personal-portfolio/savings/:portfolioId/sync` | sync | user |
| GET | `/personal-portfolio/markets/search` | searchMarkets | user |
| GET | `/personal-portfolio/markets/price` | marketPrice | user |
| GET | `/personal-portfolio/allocation` | allocation | user |
| GET | `/personal-portfolio/growth` | growth | user |
| GET | `/personal-portfolio/positions` | allPositions | user |
| GET | `/personal-portfolio/income` | income | user |
| GET | `/personal-portfolio/analysis` | analysis | user |
| GET | `/personal-portfolio/assets/:assetId` | asset | user |
| GET | `/personal-portfolio/transactions` | findAllTransactions | user |
| GET | `/personal-portfolio/connections` | findConnections | user |
| POST | `/personal-portfolio/connections` | connectBroker | user |
| PATCH | `/personal-portfolio/connections/:connectionId` | updateConnection | user |
| POST | `/personal-portfolio/connections/:connectionId/sync` | syncConnection | user |
| DELETE | `/personal-portfolio/connections/:connectionId` | deleteConnection (o que estava em portefólios manuais volta antes aos da corretora) | user |
| GET | `/personal-portfolio/connections/:connectionId/allocations` | findBrokerAllocations (cada ação e o dinheiro de cada moeda, com o portefólio escolhido — nulo = o da corretora — e os portefólios manuais para onde podem ir) | user |
| PUT | `/personal-portfolio/connections/:connectionId/allocations` | saveBrokerAllocation (`assetId` ou `currencyId` e `portfolioId`, nulo = o da corretora; o já importado muda já, menos o escolhido à mão) | user |
| PATCH | `/personal-portfolio/connections/:connectionId/transactions/:transactionId` | moveImportedTransaction (`portfolioId`: a linha — e a perna de dinheiro de uma ordem — vai para um portefólio manual e fica escolhida à mão; nulo devolve-a às escolhas) | user |
| PATCH | `/personal-portfolio/imported-transactions/:transactionId` | updateImportedTransaction (`amount` numa moeda à escolha, `currencyId`, passado para a da linha pela cotação do dia; `notes`; fica `editedAt` e a sincronização deixa de lhe mexer) | user |
| POST | `/personal-portfolio/goods` | create | user |
| POST | `/personal-portfolio/goods/prices` | prices | user |
| GET | `/personal-portfolio/goods/prices/available` | pricesAvailable | user |
| GET | `/personal-portfolio/goods/locations?q` | locations | user |
| GET | `/personal-portfolio/goods/:assetId` | find | user |
| PATCH | `/personal-portfolio/goods/:assetId` | update | user |
| POST | `/personal-portfolio/goods/:assetId/valuations` | addValuation | user |
| POST | `/personal-portfolio/goods/:assetId/sell` | sell | user |
| DELETE | `/personal-portfolio/goods/:assetId` | remove (o bem, as linhas e o dinheiro delas) | user |

Broker connections (Trading 212, or Bybit): `POST /connections` takes `provider` (`trading212` by default, or `bybit`),
`apiKey`, `apiSecret` and an optional `fromDate`, checks the key against the broker (a Bybit key must be read-only;
the regional host that accepts it is stored), stores it encrypted and creates a read-only portfolio (the cash portfolio,
or «Bybit - Conta»); the first
sync (the whole history) runs in the background and then on the connection's own interval, `syncEveryHours` (1, 24
or 168; every hour by default, changed with `PATCH`; a paused connection does not sync on its own). The key never
comes back in a response.
Portfolios that come from a connection reject manual transactions. Each sync looks 7 days back from the last imported
cash movement, so movements the broker books late with an earlier date still come in (repeats are skipped by id).

Goods (motorcycles for now, `/goods`): `POST /goods` registers one in a manual portfolio (`portfolioId`, `details` with
`vehicleType`, `brand`, `model`, `version`, `year`, `plate` and the price search `searchQuery`, `location`, `radiusKm`;
`acquisition` purchase, gift, inheritance or other; an optional `price`; `cash` new, portfolio or none; an optional
`valuation`; `valuationEveryDays` 7, 30, 90 or null). It writes a `buy` (quantity 1, worth the price or, without one, the
valuation; with no cash linked it is `in_kind`, an outside flow for the returns) and a `valuation` row (quantity 0, the
value in `amount`, the report in `valuationReport`). `POST /goods/prices` runs 2 SerpApi searches on Facebook
Marketplace (for sale and sold, around `location` within `radiusKm`) and returns the report without saving: the
listings with the automatic exclusions (token prices, parts or projects, other models), the stats (average, median,
min, max, p10, p25, p75, p90) and the value of the chosen condition (restore p10, below p25, average median, above p75,
mint p90). A valuation is a manual value or that report with the person's choices (`excludedIds`, `includedIds`,
`condition`); the server recomputes the stats. `GoodsValuationService` refreshes, every hour, the goods whose
`valuationNextAt` has passed, with the saved search and the last condition. Opening a good never searches.

Savings accounts and term deposits (`/savings/:portfolioId`, a manual portfolio): `PUT` creates or replaces the bank's
rules — `product` (savings, term, term_topup, plan), `currencyId`, `bankAccountId`, `startDate`, the term
(`termLength` in `termUnit` days or months, `renewal` none or same_term, `maxRenewals`, `maturityTarget` stay,
portfolio or out), the limits (`minOpening`, `minBalance`, `maxBalance`, `topUps` none, free or limited with
`topUpMin`, `topUpMax`, `topUpTotalMax`, `topUpUntil`), `withdrawals` before the end of the term (free, partial,
total_only, none) and the `penalty` (none, all_interest, pct_interest or lower_rate with `penaltyValue`), the interest
(`payEvery` in `payUnit`, 0 = at the end of the term, `payDay`, `capitalize` and `capitalizeFrom`, `payoutTarget`
out or portfolio, `dayCount` act_360, act_365 or 30_360, `taxPct`), `generateFrom` (what is before it is already
entered by hand), the `rates` (each from a day: fixed with optional balance `tiers`, marginal or whole, or variable,
the index value plus `spreadPct`, never below 0, with `reviewEveryMonths`) and the scheduled `contributions`. With
`dryRun=true` it saves nothing and returns the `changes` to the periods already recorded (computed before and
after) and the new summary. The engine (`helpers/savings/savingsSchedule.ts`) runs day by day and records, up to
today, each interest period (`interest` gross, `tax` withheld and, when not capitalized, the net leaving as a
withdrawal or a transfer to another portfolio), each scheduled top-up (`deposit`) and the end of the term; each row
carries `savingsPeriodId` and its role in `externalType` (`savings_gross`, `savings_tax`, `savings_payout`…).
`GET` returns the rules, the summary (balance, accrued interest, next payment, projection to the end of the term,
the term and its renewals), the periods (computed vs recorded, with the status) and the upcoming ones. A manual
deposit or withdrawal in the plan's currency must follow the rules; a withdrawal before the end of the term also
records the penalty (a `fee`, `savings_penalty`). Correcting a recorded row (`PATCH` on the transaction) marks its
period `edited` (the engine leaves it alone); deleting the main row (the gross interest, the top-up, the end of the
term) marks it `skipped` and removes the whole period; `reset` hands it back to the engine. `PATCH` and `DELETE`
on a transaction only take cash rows of a manual portfolio (not the cash leg of a buy, nor goods).

Keys with several accounts (`/setup/api-keys`, `kind` motorcycle_prices): each key is checked with SerpApi
(`account.json`, no searches used) and stored encrypted; they are used in `position` order, and one that runs out of
searches is skipped until its plan renews (`exhaustedUntil`).

Manual buys and sells (`POST /:portfolioId/transactions/position`): `kind` buy or sell, `date`, `quantity`, `price` per
unit, optional `fee`, `currencyId`, and the market, either `yahooSymbol` (a stock or ETF, created on first use) or
`instrumentId` (a Binance, Coinbase or Bybit spot pair, priced by that exchange). `cash` says where the money comes from or
goes: `new` (a deposit before a buy, a withdrawal after a sale, so returns don't count it as a gain), `portfolio` (the
balance of `cashPortfolioId`, or of the same portfolio), `asset` (only for a pair quoted in a dollar stablecoin, in USD:
the stablecoin held in `cashPortfolioId` or the same portfolio leaves as a sale at 1 USD on a buy, or comes in as a buy on a
sale) or `external` (crypto, no money: the coins come in or leave at that price as `in_kind`). It writes the position row
and the money row (`transfer_out`/`transfer_in`, or the stablecoin row), and refuses to sell more than the portfolio holds
(the stablecoin too). `GET /markets/search?kind=stock|crypto&source=binance|coinbase|bybit&q` finds
markets; `GET /markets/price?yahooSymbol|instrumentId&date` gives the last close up to that day.

`GET /summary?currencyId&range` is cached in memory per user, currency and range until the data changes (transactions,
portfolios, connections, the latest hourly rate, stock closes) or 15 minutes pass (5 in the 7-day and 24-hour ranges,
which value stocks at Yahoo's hourly prices). `GET /transactions` is paginated (`page`, `take` up to 100, default 20) and
also returns `total` and `net`: cash in minus cash out of every matching transaction, in `currencyId` at each day's rate.

### platform

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/platform` | create | admin |
| GET | `/platform` | findAll (`type`: os tipos separados por vírgulas) | user |
| GET | `/platform/prop-firms/status` | propFirmStatus | admin |
| POST | `/platform/prop-firms/sync` | syncPropFirms | admin |
| GET | `/platform/connections` | connections | admin |
| GET | `/platform/exchanges` | exchanges | admin |
| POST | `/platform/exchanges/sync` | syncExchanges | admin |
| GET | `/platform/prop-firms` | propFirmsFromDatabase | admin |
| GET | `/platform/prop-firms/compare` | comparePropFirms | admin |
| GET | `/platform/:id` | findOne | user |

### simulation

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/simulations` | create | user |
| POST | `/simulations/delete` | deleteMany | user |
| GET | `/simulations` | findAll | user |
| GET | `/simulations/:id` | findOne | user |
| GET | `/simulations/:id/trades` | findTrades | user |
| GET | `/simulations/:id/trades/summary` | summarizeTrades | user |
| GET | `/simulations/:id/chart` | findChart | user |
| POST | `/simulations/:id/cancel` | cancel | user |
| DELETE | `/simulations/:id` | delete | user |

### software

The company's software (module `software`, permissions `software.view|create|edit|delete`; every route also needs the module on). Each GitHub connection is the fine-grained token of one repository, stored encrypted and never returned; the only write to GitHub is closing or reopening an issue when its status changes (and only with a key that can write issues).

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/company/:companyId/software` | findAll (with the `owner`, the `labels` and `_count.payments`/`repositories`/`components`; the payment form and the side menu read it too) | software.view, payments.create or payments.edit |
| POST | `/company/:companyId/software` | create (`name`, `kind`, `status`, `pricingModel`, `tagline`, `description`, `color` 0–7, `ownerId` — the company owner or an active member with an account —, `techStack`, `license`, `audience`, `currentVersion`, `website`, `docsUrl`, `supportEmail`, `startedAt`, `launchedAt`, `labelIds`; the `slug` comes from the name, unique in the company, and never `todos`) | software.create |
| GET | `/company/:companyId/software/:software?months` | findOne — by id or slug: the software (with the `owner`, the `labels` and the `components` in order), `totals`/`byCategory`/`byMonth` in the company currency (`amount × exchangeRate`, completed only, summed in SQL over all of its payments; `months` 1–60, default 12) and the linked GitHub repositories (with `issuesSyncedAt` and the connection's `canWriteIssues`, `paused`, `pollMinutes`, `lastError`) | software.view |
| GET | `/company/:companyId/software/:software/payments?page` | payments — a page (10, newest first; `page` from 1) of the software's payments (with `softwareCategory` and `companyAmount`): `items`, `total`, `page`, `pageSize` | software.view |
| PATCH | `/company/:companyId/software/:software` | update (the same fields, all optional; a new name gives a new slug; `labelIds` replaces the labels) | software.edit |
| POST | `/company/:companyId/software/:software/components` | createComponent (`name`, `kind` web, android, ios, desktop, backend, api, extension, cli, selfhost or other, `status`, `url`, `storeUrl`, `version`, `notes`; goes last; at most 50) | software.edit |
| POST | `/company/:companyId/software/:software/components/reorder` | reorderComponents (`ids`: all the parts, in the new order; returns them) | software.edit |
| PATCH | `/company/:companyId/software/:software/components/:componentId` | updateComponent | software.edit |
| DELETE | `/company/:companyId/software/:software/components/:componentId` | deleteComponent | software.edit |
| GET | `/company/:companyId/software/:software/issues?status&skip&take&kind&state&label&author&search` | issues — the repositories of the software and their stored issues and PRs (`GithubIssue`, newest update first; `githubId` as text; `statusChangedBy`), filtered in the database (`kind` issue/pull, `state` open/closed, `label`, `author`, `search` in the title or `#number`) and paged per board column: without `status`, `columns` (each status with its `total` and its first `take`, default 50, max 100), `total`, and the `labels`/`authors` for the filters; with `status`, only that column from `skip` (the «Load more»). Issues GitHub no longer has (`state` deleted) are left out. Never calls GitHub | software.view |
| POST | `/company/:companyId/software/:software/issues/sync` | syncIssues — reads the software's repositories on GitHub now (joins a read already running for the same repository instead of starting another; throttled per user, 6/min); returns `{ id, count }` or `{ id, error }` per repository | software.view |
| DELETE | `/company/:companyId/software/:software` | delete (the payments stay, without the software and the category; the parts and the label links go with it) | software.delete |
| GET | `/company/:companyId/software-overview?months` | overview — every software: `counts` by status, `totals`/`byMonth`/`byCategory` (as on a software's page), `ranking` by net, `upcoming` (launch date from today, not discontinued, up to 6), `labels` (count and net of each; a software with two labels counts in both), `unlabelled` and `issues` (each software with open issues or PRs on GitHub: `open`, `issues`, `pulls`, `byStatus`; most first) | software.view |
| GET | `/company/:companyId/software-people` | people — who can be a software's owner: the company owner (`isOwner`) and the active members with an account | software.view, software.create or software.edit |
| GET | `/company/:companyId/software-labels` | findLabels (with `_count.software`) | software.view |
| POST | `/company/:companyId/software-labels` | createLabel (`name`, unique in the company — 409 —, `color` 0–7) | software.create or software.edit |
| PATCH | `/company/:companyId/software-labels/:labelId` | updateLabel (`name`, `color`) | software.edit |
| DELETE | `/company/:companyId/software-labels/:labelId` | deleteLabel (it leaves every software) | software.edit |
| GET | `/company/:companyId/github/connections` | connections (each with its `repositories`, `canWriteIssues` and `needsChoice` — an older key with several repositories) | software.view |
| POST | `/company/:companyId/github/connections/check` | check (throttled per user, 10/min) — `token` → the account (`GET /user`) and the repositories it sees (`GET /user/repos`); with exactly one, `canWriteIssues` (the repo `permissions` and a POST of an issue without a title, which GitHub refuses with 422 without creating anything); nothing is saved or written | software.edit |
| POST | `/company/:companyId/github/connections` | connect (`token`, `githubId` — one of the repositories the token sees —, `softwareId`, `pollMinutes` 5, 15 or 60): a connection with that one repository, watched and linked to the software; `canWriteIssues` probed; 409 if the repository is already connected in the company; the issues start reading in the background | software.edit |
| PATCH | `/company/:companyId/github/connections/:id` | updateConnection (`name`, `pollMinutes`, `paused`, `token` — any account, but it must see the connection's repository; `canWriteIssues` probed again) | software.edit |
| DELETE | `/company/:companyId/github/connections/:id` | deleteConnection (and its repository and issues) | software.edit |
| POST | `/company/:companyId/github/connections/:id/refresh` | refreshConnection — reads the repository again on GitHub and probes `canWriteIssues`; a failure goes to `lastError` (400) | software.edit |
| POST | `/company/:companyId/github/connections/:id/keep` | keepRepository (`repositoryId`) — an older key with several repositories keeps this one; the others linked to a software move to new connections with the same key (same repository ids, so the workflow triggers stay), the unlinked ones are removed; returns `moved`, `removed` | software.edit |
| PATCH | `/company/:companyId/github/repositories/:id` | updateRepository (`softwareId`, a software of the company or null; `watched`) | software.edit |
| PATCH | `/company/:companyId/github/issues/:id` | updateIssue (`status` backlog, todo, in_progress, review, done or cancelled; saves who and when). To done or cancelled it closes the issue on GitHub (`state_reason` completed or not_planned) and back reopens it, only with `canWriteIssues` and never for PRs; returns `issue`, `github` (`updated` — with the `updated_at` GitHub returns, so an older sync does not overwrite it —, `local`, `failed` — GitHub refused, the change stays local and only a 401/403 that is not the rate limit clears `canWriteIssues` —, `missing` — a 404: the issue no longer exists on GitHub, it is marked `deleted` and leaves the board, `issue` is null —, `none`) and `message` | software.edit |

### system

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/system/version?lang` | version (the installed version and its notes) | admin |
| GET | `/system/releases` | releases | admin |
| POST | `/system/update` | update | admin |
| GET | `/system/update/status` | updateStatus | admin |
| GET | `/system/backups` | backups (whether they work here, the encrypted backups made in the app and the current task) | admin |
| GET | `/system/backups/status` | backupStatus (the current or last task, with the log) | admin |
| POST | `/system/backups` | createBackup (`passphrase`, ≥ 12 characters: the whole installation — database, configuration with the `ENCRYPTION_KEY`, documents — encrypted with it; 202) | admin |
| POST | `/system/backups/upload` | uploadBackup (multipart `file`, no size limit: a backup to restore; returns `upload`) | admin |
| POST | `/system/backups/restore` | restoreBackup (`name` or `upload`, and `passphrase`; replaces the whole installation, rolls back on failure; 202) | admin |
| GET | `/system/backups/:name/download` | downloadBackup | admin |
| DELETE | `/system/backups/:name` | deleteBackup (202) | admin |
| GET | `/versions?lang` | findAll (every release with its notes and `current`, the version in use) | user |

### tax

| Method | Path | Handler | Access |
|---|---|---|---|
| POST | `/tax` | create | admin |
| GET | `/tax` | findAll | user |

### time-tracking

The company time bank (part of every company, permissions `timesheet.view` / `timesheet.manage`). The solidtime key is stored encrypted and never returned.

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/company/:companyId/time-tracking/connections` | connections | timesheet.view |
| POST | `/company/:companyId/time-tracking/connections/check` | check | timesheet.manage |
| POST | `/company/:companyId/time-tracking/connections` | connect | timesheet.manage |
| PATCH | `/company/:companyId/time-tracking/connections/:id` | updateConnection (`paused`, `syncEveryHours`, `token`, `importFrom` — the entries only from that day; changing it re-reads everything from it) | timesheet.manage |
| DELETE | `/company/:companyId/time-tracking/connections/:id` | deleteConnection | timesheet.manage |
| POST | `/company/:companyId/time-tracking/connections/:id/sync` | syncNow | timesheet.manage |
| GET | `/company/:companyId/time-tracking/clients` | clients | timesheet.view |
| PATCH | `/company/:companyId/time-tracking/clients/:id` | updateClient (`billingCycle` monthly or hours; `rates`, every dated hourly rate `{fromDate, hourlyRate}`, replaces the previous ones: each applies from its day in Lisbon, before the first `hourlyRate`; among the rest) | timesheet.manage |
| GET | `/company/:companyId/time-tracking/people` | people | timesheet.view |
| PATCH | `/company/:companyId/time-tracking/people/:id` | updatePerson | timesheet.manage |
| GET | `/company/:companyId/time-tracking/hours` | hours | timesheet.view |
| GET | `/company/:companyId/time-tracking/entries` | entries | timesheet.view |
| GET | `/company/:companyId/time-tracking/summary` | summary | timesheet.view |
| GET | `/company/:companyId/time-tracking/pending?tz` | pending — what each client still owes (one per month or one with all the hours, by `billingCycle`) and what the company still owes each person, per month | timesheet.view |
| GET | `/company/:companyId/time-tracking/settlements?clientId&personId` | settlements | timesheet.view |
| POST | `/company/:companyId/time-tracking/settlements` | createSettlement — the client paid the company (`mode` range | hours | entries; `tipAmount` on top; always records the receipt in `toBankAccountId`, so also `payments.create`) | timesheet.manage |
| PATCH | `/company/:companyId/time-tracking/settlements/:id` | updateSettlement — `paidAt`, the day the client paid (the receipt in Payments follows, so also `payments.edit`) | timesheet.manage |
| DELETE | `/company/:companyId/time-tracking/settlements/:id` | deleteSettlement (with a receipt also `payments.delete`) | timesheet.manage |
| GET | `/company/:companyId/time-tracking/payouts?personId` | payouts | timesheet.view |
| POST | `/company/:companyId/time-tracking/payouts` | createPayout — the company paid the worker (`entryIds`, `personId` + `fromDate`/`toDate`, or `personId` + `amount` alone — the oldest unpaid hours up to it; always records the payment from `fromBankAccountId`, so also `payments.create`) | timesheet.manage |
| PATCH | `/company/:companyId/time-tracking/payouts/:id` | updatePayout — `paidAt` (the payment in Payments and the payer's own income follow, so also `payments.edit`); a payout worth more than its hours keeps the rest as credit (`creditAmount`), spent on the person's next hours after each sync | timesheet.manage |
| DELETE | `/company/:companyId/time-tracking/payouts/:id` | deletePayout (with a payment also `payments.delete`) | timesheet.manage |

### user

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/user/me` | findCurrent | user |
| PATCH | `/user/me/password` | changePassword | user |
| GET | `/user` | findAll | admin |
| POST | `/user` | create | admin |
| PATCH | `/user/:id` | update | admin |
| DELETE | `/user/:id` | remove | admin |
| POST | `/user/:id/block` | block | admin |
| DELETE | `/user/:id/block` | unblock | admin |

### sanctions

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/sanctions` | findSanctions | user |

### submarine-cables

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/submarine-cables` | findCables | user |
| GET | `/submarine-cables/:id` | findCable | user |

### world-events

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/world-events` | findEvents | user |

### workflow

Todas com o módulo `workflows` ligado na empresa; o papel no workflow (owner, editor, runner, viewer) decide o resto.

| Method | Path | Handler | Access |
|---|---|---|---|
| GET | `/company/:companyId/workflows` | findAll | user |
| POST | `/company/:companyId/workflows` | create | user |
| POST | `/company/:companyId/workflows/import` | import — `{ name, description?, graph: { nodes, edges }, settings? }` (`workflows.create`): validated like a save against whoever imports, created disabled, the importer is owner | user |
| GET | `/company/:companyId/workflows/nodes` | nodes — the AI steps only with the Anthropic key in Settings → APIs; each type with `category`, `app`, `ports`, `portsFrom` (the config list whose entries are extra ports: the switch's `cases`, the AI classifier's `categories`), `sideEffects` and `config` (the common `retries`, `retryMinutes`, `timeoutSeconds`, `onFail` included) | user |
| GET | `/company/:companyId/workflows/options` | options — also `githubRepos` (`{ id, fullName, canWrite }`), `workflows` (`{ id, name, enabled, trigger }`) and `members` (`{ id, name, hasAccount }`) | user |
| GET | `/company/:companyId/workflows/agenda` | agenda — what runs next: the schedule and interval triggers of enabled workflows, the runs waiting in a «Wait» and the steps waiting to retry (`{ kind, id, workflowId, runId, name, software, project, at, detail, nodeTypes }[]`, by `at`) | user |
| GET | `/company/:companyId/workflows/templates` | templates — `{ key, nodeTypes }[]` (the texts are in the frontend, `workflows.templates.<key>`) | user |
| POST | `/company/:companyId/workflows/templates/:key` | fromTemplate — `{ name, description? }` (`workflows.create`): a workflow from a template, created disabled like an import | user |
| GET | `/company/:companyId/workflows/runs` | companyRuns | user |
| GET | `/company/:companyId/workflows/:workflowId` | findOne — with `triggerWarning` (`queue_full`: the GitHub trigger is waiting for the queue), `warnings` (`{ nodeId, code, params }[]`: `unreachable`, `for_each_no_item`, `token_not_upstream`, `no_steps`) and `nextRunAt` (the next round of a schedule or interval trigger) | user |
| PATCH | `/company/:companyId/workflows/:workflowId` | update — only the new or changed nodes are checked against whoever saves; each node keeps its author (`settings.nodeAuthors`), re-checked at run time | user |
| DELETE | `/company/:companyId/workflows/:workflowId` | remove | user |
| POST | `/company/:companyId/workflows/:workflowId/enabled` | setEnabled | user |
| POST | `/company/:companyId/workflows/:workflowId/run` | run — body `{ data? }` (at most 20 000 characters as JSON, 413): the steps read it in `{{trigger.data.x}}` and `{{x}}`; `@UserThrottle` (20/min); 429 with 50 runs already queued in the workflow | user |
| POST | `/company/:companyId/workflows/:workflowId/simulate` | simulate — `{ graph: { nodes, edges }, data?, nodeId? }` (editor): runs the unsaved design in memory and stores nothing; reading steps run for real with the caller's permissions, writing steps (`sideEffects`) only say what they would do; `{ steps: [{ nodeId, status, port, output, error, simulated: true }], warnings }`; `@UserThrottle` (20/min) | user |
| POST | `/company/:companyId/workflows/:workflowId/test-node` | testNode — `{ graph, nodeId, inputs?, data?, dryRun? }` (editor): runs one step with the outputs of the steps before it (`inputs`, else the last run's); a writing step only says what it would do unless `dryRun: false` (needs `run` too); `{ nodeId, status, port, input, output, error, simulated }`; `@UserThrottle` (20/min) | user |
| GET | `/company/:companyId/workflows/:workflowId/samples` | samples — the newest output of each step (`{ [nodeId]: output }`), the sample data of the editor | user |
| GET | `/company/:companyId/workflows/:workflowId/runs` | runs | user |
| GET | `/company/:companyId/workflows/:workflowId/runs/:runId` | findRun | user |
| POST | `/company/:companyId/workflows/:workflowId/runs/:runId/retry` | retry — from the failed step: the steps that succeeded are kept as they were; `@UserThrottle` (20/min); a run is retried once (`retryOfId`, a second retry is 409); 429 with a full queue | user |
| POST | `/company/:companyId/workflows/:workflowId/runs/:runId/rerun` | rerun — again from the trigger with the same data; the same limits as the retry | user |
| POST | `/company/:companyId/workflows/:workflowId/runs/:runId/resume` | resume — a run waiting in a «Wait» goes on now | user |
| POST | `/company/:companyId/workflows/:workflowId/runs/:runId/cancel` | cancel — queued, running or waiting; the runs started inside it (for each, subworkflow) are cancelled too | user |
| GET | `/company/:companyId/workflows/:workflowId/versions` | versions | user |
| POST | `/company/:companyId/workflows/:workflowId/versions/:versionId/restore` | restore | user |
| POST | `/company/:companyId/workflows/:workflowId/members` | addMember | user |
| PATCH | `/company/:companyId/workflows/:workflowId/members/:memberId` | updateMember | user |
| DELETE | `/company/:companyId/workflows/:workflowId/members/:memberId` | removeMember | user |
