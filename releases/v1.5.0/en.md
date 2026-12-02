v1.5.0 — Time tracking payments

### Features
- **backend**: every "client paid" and every payout from the time tracking is now a company payment (a bank account is required; deleting the payment makes the hours unpaid again); tips on top of a client payment; paying a person just an amount (the oldest unpaid hours up to it); connections take a "data from" date; clients pay monthly or by the hours; solidtime clients are linked to (or created as) company clients on each sync; a pending endpoint with what each client owes and what each person is owed
- **frontend**: the payments list shows the time tracking pending items with "Received" and "Pay"; the company overview has finance cards (income, expenses, net this month and this year, to receive, to pay); a dedicated solidtime card in connected apps with the "data from" date; settle by month and a "Pay a person" popover; the hours page is just the filters and the entries table
