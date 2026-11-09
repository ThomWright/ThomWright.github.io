---
layout: pattern
title: Handling out of order messages
short: out-of-order-messages
group: other
description: Reliably process dependent messages in any order
sort_key: 1
---

## Context

Messages are usually not guaranteed to arrive in order. However, sometimes messages have logical ordering. When there is a hard dependency between messages, it might not be possible to process later messages (in the logical ordering) without information from earlier messages.

In many cases the messages arrive in the expected order _almost_ all of the time, so if a system is unable to handle out of order messages it might go unnoticed for a long time.

## Example

A payment goes through the following lifecycle:

```text
created -> succeeded
       `-> failed
```

With the following associated events:

```protobuf
message PaymentCreated {
  string id = 1;
  google.protobuf.Timestamp created_at = 2;
  uint64 amount = 3;
  string currency = 4;
}

message PaymentSucceeded {
  string id = 1;
  google.protobuf.Timestamp succeeded_at = 2;
}

message PaymentFailed {
  string id = 1;
  google.protobuf.Timestamp failed_at = 2;
}
```

It might be expected that `PaymentCreated` will always be received first, but this is not guaranteed. The `PaymentCreated` event contains potentially vital information (amount and currency) not included in the later events. With this design, it might be difficult to process `PaymentSucceeded` independently without that information.

## Problem

How do we gracefully handle out of order messages, even when there are hard dependencies between them?

## Solutions

Several solutions exist to this problem, each with their own trade-offs.

### Independently processable messages

If possible, design the messages such that they can be processed in any order. For example, the `PaymentSucceeded` event could contain all the necessary information to be processed without any preceding events.

```proto
message PaymentCreated {
  string id = 1;
  google.protobuf.Timestamp created_at = 2;
  uint64 amount = 3;
  string currency = 4;
}

message PaymentSucceeded {
  string id = 1;
  google.protobuf.Timestamp succeeded_at = 2;
  uint64 amount = 3;
  string currency = 4;
}

message PaymentFailed {
  string id = 1;
  google.protobuf.Timestamp failed_at = 2;
  uint64 amount = 3;
  string currency = 4;
}
```

This approach has the downside that lots of data might need to be sent repeatedly. This is less efficient than sending deltas (only the data that has changed), especially for large payloads.

Self-contained messages can still arrive in an order that would move the state backwards: `PaymentCreated` arriving after `PaymentSucceeded` must not set the payment back to `created`. Treat the lifecycle as a state machine with allowed transitions (`created -> succeeded`, `created -> failed`), and only apply a message if it moves the payment along an allowed transition. Otherwise skip it: it is stale, and the current state already includes everything it carried.

```sql
-- PaymentCreated: does nothing if a later event already inserted the payment
INSERT INTO payments (id, amount, currency, status)
VALUES ($1, $2, $3, 'created')
ON CONFLICT (id) DO NOTHING;

-- PaymentSucceeded: only moves forwards from created
INSERT INTO payments (id, amount, currency, status)
VALUES ($1, $2, $3, 'succeeded')
ON CONFLICT (id) DO UPDATE SET status = 'succeeded'
WHERE payments.status = 'created';
```

If that is not possible, then consider a design such as the following.

### Ordered event log

Given two events with a natural ordering `A -> B`, where we are unable to process `B` until `A` has arrived:

Handler for A

: _Ensure that if `B` arrives first, we process it as soon as `A` arrives._

  1. Insert event `A` into an ordered log
  2. Check for presence of associated event `B` in the log, prior to `A`
     - If exists, process `A` and then `B`
     - Else, process `A` as usual

Handler for B

: _Ensure that if `B` arrives first, it is stored for later._

  1. Insert event `B` into an ordered log
  2. Check for presence of associated event `A` in the log, prior to `B`
     - If exists, process `B`
     - Else, no-op

This solution relies on an ordered event log, where it is guaranteed that if an event with [ordinal](https://en.wikipedia.org/wiki/Ordinal_number) N exists in the log, all events with ordinal < N exist in the log and are visible.

Database sequences don't give this guarantee on their own: transactions can commit in a different order from the one in which they took their sequence numbers. One way to get it is to take a lock while inserting into the log, so inserts happen one at a time. Inserting in batches makes up some of the lost throughput. Partitioning the log, e.g. by payment ID, gets back some concurrency, because only events for the same payment need ordering.

With at-least-once delivery, the same event can be handled more than once, e.g. after a crash between inserting it into the log and processing it. Either handler might then process an event that has already been processed, so processing must be [idempotent]({% link _failure-patterns/glossary.md %}#idempotency).

Building this by hand is a lot of work. If you control how the events are published, a message log with per-key ordering can provide this ordering, e.g. Kafka, publishing every event for a payment with the payment ID as its key. Consumers still see redeliveries, so processing must still be idempotent.

Using the payment example above, if `PaymentSucceeded` arrives before `PaymentCreated`:

1. `PaymentSucceeded` arrives. It is inserted into the log. No prior `PaymentCreated` is found, so it is a no-op.
2. `PaymentCreated` arrives. It is inserted into the log. A `PaymentSucceeded` event is found in the log, so both are processed together.

If `A` never arrives, `B` stays in the log unprocessed, so consider monitoring for events that have waited too long.

An event log might not be necessary, but is a nice general-purpose solution to this problem.

### Delay and replay

Another option is to simply delay the processing of an out of order message, in the hope that the required preceding message(s) will arrive soon.

This has the drawback of creating unnecessary delays. If we delay message `B` for one minute, but the required message `A` arrives after one second, then we will process `B` 59 seconds later than necessary. Ideally, we want to process messages as soon as possible.

If the preceding message never arrives, e.g. because it was lost or never published, the delayed message is replayed forever. Limit how many times a message can be delayed, then move it to a dead letter queue, as with [reliable retries]({% link _failure-patterns/reliable-retries.md %}).

Also, this approach is in some sense a "hack". The system is not able to properly handle the out of order messages, so we delay them until they _are_ in order. Arguably a better approach is to design the system such that it can handle messages in any order.
