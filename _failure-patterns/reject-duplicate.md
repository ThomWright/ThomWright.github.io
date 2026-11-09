---
layout: pattern
title: Reject duplicate requests
short: reject-duplicate
group: antipattern
description: Return an error when a duplicate request is detected
related:
  - change-record
  - idempotency-key
  - idempotency-key-lock
  - reject-non-identical
  - response-record
---

## Problem

What response should a server send when it detects a duplicate of a previously processed request, e.g. because it shares the same [idempotency key]({% link _failure-patterns/idempotency-key.md %})?

## Non-solution

Return an error, e.g. an HTTP 4xx.

This is a poor solution, because it puts an unnecessary burden on the client to handle this error case. This becomes a significant burden when the error response does not return the same information as the original successful response. Sometimes this can even make it impossible to build a client which handles this error case.

Imagine an endpoint, `POST /bookings`, used to create a new booking on a website. Upon successful creation, the server returns the ID of the new booking in the response. However, when it detects a duplicate request, it returns HTTP 409 without any information about the booking.

If the client requires this ID, e.g. to save it to its own database, then this becomes tricky. It might be possible to query the server to find this booking, but without some other unique property and a suitable API this might be difficult or impossible. Regardless, the client needs to do more work to fetch the information about the booking because it is missing from the response.

Instead, consider returning the same successful response that was returned for the original request, e.g. using a [response record]({% link _failure-patterns/response-record.md %}). There is no good reason to return an error here – the client has not done anything wrong. It might simply be retrying because it didn't receive the response the first time, which is correct behaviour.

Concurrent duplicates need more thought, because the original request might not have finished yet. There are a few options:

- **Process both concurrently.** The client gets a good experience, but the operation must be safe to run concurrently, which can take care to get right, e.g. using an [atomic read-then-write]({% link _failure-patterns/atomic-read-then-write.md %}) so the second request returns the result stored by the first.
- **Wait for the original request to finish**, then return its response. This is also a good client experience and simple to reason about, but needs an [idempotency key lock]({% link _failure-patterns/idempotency-key-lock.md %}) and a limit on how long to wait.
- **Return an error telling the client to retry later**, e.g. HTTP 409 Conflict. This is the simplest option and easy to reason about however complex the operation is, but it adds latency and gives the client another error to handle.

Unlike the error above, a retry-later error is temporary: once the original request has finished, a retry gets the original response.
