---
layout: pattern
title: ACID transaction
short: acid-transaction
redirect_from:
  - /failure-patterns/atomic-transaction
  - /failure-patterns/atomic-transaction/
group: single-system
description: Perform multiple writes, such that either all of them or none of them succeed
sort_key: 1
---

## Context

Many operations perform multiple writes on a single database, all of which must be applied (or none of them) to ensure [consistency]({% link _failure-patterns/glossary.md %}#consistency). These writes should not be observable in an inconsistent state, and should not be lost as a result of a [crash]({% link _failure-patterns/glossary.md %}#crash).

## Example

A customer places an order to purchase multiple items. The server needs to store details about the order and reduce stock counts for each item. If the server crashes part way through, stock counts for some items could be reduced but not others.

## Problem

How do we ensure the system does not get left in an inconsistent state when the system crashes after applying a subset of writes?

## Solution

Perform all writes inside a transaction in an ACID database. Either all writes will succeed or none of them will.

{% include callout.html
  type="warning"
  content="A transaction alone doesn't stop concurrent orders interfering with each other. With the default [isolation](/failure-patterns/glossary/#isolation) level in many databases (e.g. `READ COMMITTED` in PostgreSQL), two orders can both read a stock count of 1 and both buy the last item. See [Atomic read-then-write](/failure-patterns/atomic-read-then-write/) for ways to prevent this, and [Transaction isolation in PostgreSQL](/2022/01/11/postgres-isolation-levels/) for more on isolation levels."
%}

{% include callout.html
  type="aside"
  content="If the connection fails while committing, `COMMIT` can return an [indefinite error](/failure-patterns/glossary/#indefinite-error): the transaction may or may not have been applied. Retrying the whole transaction could then apply the writes twice, for example creating a second order. To make retries safe, consider using an [idempotency key](/failure-patterns/idempotency-key/) in a unique column, so a retry conflicts instead of duplicating the writes. The key can go on an existing row, such as the order, or in a dedicated [change record](/failure-patterns/change-record/)."
%}

## See also

- [Wikipedia: ACID](https://en.wikipedia.org/wiki/ACID)
- [PostgreSQL: Transactions](https://www.postgresql.org/docs/15/tutorial-transactions.html)
- [Amazon DynamoDB Transactions: How it works](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html)
- [Transaction isolation levels](https://en.wikipedia.org/wiki/Isolation_(database_systems)#Isolation_levels)
- [PostgreSQL isolation levels]({% post_url 2022-01-11-postgres-isolation-levels %})
- [Atomic phases](https://brandur.org/idempotency-keys#atomic-phases)
