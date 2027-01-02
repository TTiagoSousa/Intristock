# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

## [3.8.0] - 2027-01-02

### Added
- **portfolio**: cash transfers between manual portfolios, an amount or everything on the day, deleted together

## [3.7.0] - 2027-01-01

### Added
- **finances**: personal bank accounts page and confirmation of savings interest payments with withholding and fees

## [3.6.0] - 2027-01-01

### Added
- **connected-apps**: Gmail, Drive and Tasks per company with Gmail rules, workflow steps and app permissions

## [3.5.1] - 2026-12-29

### Changed
- **software**: remove the GitHub integration, keeping projects, workflows and the tables

## [3.5.0] - 2026-12-28

### Added
- **workflows**: app-based step picker, step testing, run resume and rerun, agenda and templates like MyHomeLab

### Fixed
- **workflows**: show the AI steps only when the Anthropic key is set

## [3.4.0] - 2026-12-28

### Added
- **workflows**: port the MyHomeLab workflow engine and editor with schedules, flow steps, company, GitHub and AI actions, simulation and import/export

## [3.3.0] - 2026-12-27

### Added
- **software**: connect a GitHub repository from the connected apps page

## [3.2.0] - 2026-12-27

### Added
- **software**: add the software, projects and workflows modules with the GitHub link
- **company**: add invoices, recurring payments, budgets, period lock, change log, documents, CSV exports, group view, production, machine hours and FIFO costing

## [3.1.0] - 2026-12-20

### Added
- **simulation**: the Overview with 12 key figures, the current state and the equity against buy & hold
- **simulation**: the trade Journal (list with the filter summary, replay and best and worst trades), with each trade's R
- **simulation**: the Hours tabs: hour × day map, best and worst combinations, entry and exit hour, weekday, seasonality, night and by entry
- **simulation**: the Sessions and gaps tabs: world sessions with session rules run in the engine, key moments, working hours, weekends and gaps, and liquidity
- **ui**: redesigned theme tokens and surfaces, and page headers on the dashboards
- **invitations**: the invitations page is cleared ahead of its redesign (answers stay in the bell)

## [3.0.0] - 2026-12-17

### Added
- **companies**: suppliers and clients (also from the prop firm catalog) and groups, items, payments and receipts with taxes, other currencies and documents, average-cost stock, depreciating assets, bank accounts with balances and the monthly summary; the overview with income, expenses, net for the month and the year, to receive and to pay
- **companies**: roles with the permissions they grant, members with or without an account, invitations, salaries and freelance pay proposed and accepted by the member, contracts and documents, upcoming payments and the confirmation of each payment received
- **time tracking**: connected to solidtime; client rates from a date, monthly or by-the-hour clients, hour packs, tips, payouts to each person with a share per client and the credit left over, editable payment dates, and the expected date each client pays
- **finances**: income, expenses (with items, categories and subscriptions), debts and portfolios, each with its dashboard in EUR, USD, GBP or BRL at each day's and hour's rate
- **portfolios**: Trading 212 and Bybit accounts, manual buys and sells of stocks, ETFs and crypto (also paid with stablecoins or from outside), motorcycles valued from listings, savings accounts and term deposits with the bank's rules, returns and allocation
- **portfolios**: growth since the start, this year and this month on the total card, and new Positions, Asset (candle chart with the buys and the average cost), Income and Analysis (monthly returns, drawdowns, exposure and concentration) pages
- **markets**: a world map with GDELT events, military bases, submarine cables, sanctions, fires and cyber threats, with saved tabs
- **trading**: a strategy simulator on Binance, Coinbase and Bybit candles, with the chart and live tests with paper orders; the report is being rebuilt
- **calculators**: compound interest with saved simulations
- **administration**: users, external APIs, taxes, platforms (banks, brokers, exchanges and prop firms), in-app updates one version at a time and encrypted full-installation backups created, downloaded and restored from the app
- **installation**: one line installs everything on a Proxmox VM, with signed releases, verified backups, a stale-backup warning, `intristock-restore` and an encrypted off-site copy of the configuration

### Removed
- **call center**: the data tables, leads, the Shopify connection and the `/w/` workspace; the module is disabled in the database
- **trading**: the simulation report (Summary and Trades are empty until the rebuild)

### Notes
- The repository history restarts at this version: v2.0.0 is no longer published. An install on v2.0.0 updates to this one with nothing to do by hand.

[Unreleased]: https://github.com/TTiagoSousa/Intristock/compare/v3.8.0...HEAD
[3.8.0]: https://github.com/TTiagoSousa/Intristock/compare/v3.7.0...v3.8.0
[3.7.0]: https://github.com/TTiagoSousa/Intristock/compare/v3.6.0...v3.7.0
[3.6.0]: https://github.com/TTiagoSousa/Intristock/compare/v3.5.1...v3.6.0
[3.5.1]: https://github.com/TTiagoSousa/Intristock/compare/v3.5.0...v3.5.1
[3.5.0]: https://github.com/TTiagoSousa/Intristock/compare/v3.4.0...v3.5.0
[3.4.0]: https://github.com/TTiagoSousa/Intristock/compare/v3.3.0...v3.4.0
[3.3.0]: https://github.com/TTiagoSousa/Intristock/compare/v3.2.0...v3.3.0
[3.2.0]: https://github.com/TTiagoSousa/Intristock/compare/v3.1.0...v3.2.0
[3.1.0]: https://github.com/TTiagoSousa/Intristock/compare/v3.0.0...v3.1.0
[3.0.0]: https://github.com/TTiagoSousa/Intristock/releases/tag/v3.0.0
