# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

## [2.0.0] - 2026-12-02

### Added
- **companies**: suppliers and clients (also from the prop firm catalog) and groups, items, payments and receipts with taxes, other currencies and documents, average-cost stock, depreciating assets, bank accounts with balances and the monthly summary; the overview with income, expenses, net for the month and the year, to receive and to pay
- **companies**: roles with the permissions they grant, members with or without an account, invitations, salaries and freelance pay proposed and accepted by the member, contracts and documents, upcoming payments and the confirmation of each payment received
- **time tracking**: connected to solidtime (with a day the data starts from); clients get linked to the company clients; each client pays monthly or by the hours, for a month, some dates or some hours, with tips; what the company pays each person by month, dates or just an amount; all of it is company payments, and what is still to receive and to pay shows as pending in the payments list
- **call center**: data tables imported or linked to Shopify, joined tables, protected personal columns, lead boards with calls, outcomes, callbacks, assignment, automations and a dashboard
- **finances**: income, expenses (with items, categories and subscriptions), debts and portfolios, each with its dashboard in EUR, USD, GBP or BRL at each day's and hour's rate
- **portfolios**: Trading 212 (cash, stocks and dividends, choosing the portfolio for each), manual buys and sells of stocks, ETFs and crypto, motorcycles valued from listings, savings accounts and term deposits with the bank's rules, returns, allocation and the time of each transaction
- **trading**: a strategy simulator on Binance and Coinbase candles, with the full report, robustness tests, comparisons, other markets and live tests with paper orders
- **calculators**: compound interest with saved simulations
- **administration**: users, external APIs, taxes, platforms (banks, brokers, exchanges and prop firms) and in-app updates, one version at a time
- **installation**: one line installs everything on a Proxmox VM, with signed releases, verified backups, a stale-backup warning, `intristock-restore` and an encrypted off-site copy of the configuration

### Notes
- The repository history restarts at this version: v1.0.0 to v1.5.0 are no longer published. An install on any of them updates to this one with nothing to do by hand.

[Unreleased]: https://github.com/TTiagoSousa/Intristock/compare/v2.0.0...HEAD
[2.0.0]: https://github.com/TTiagoSousa/Intristock/releases/tag/v2.0.0
