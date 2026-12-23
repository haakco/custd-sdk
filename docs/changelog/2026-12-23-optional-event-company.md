# Events no longer need `companySlug`

Custd takes an event's company from the credential that sends it. The Go, JavaScript, Python and PHP SDKs refused
an event without `companySlug` even though Custd accepts one. They now send it.

## What changed

- Event validation accepts an event without `companySlug`. When you do send it, it must be the credential's own
  company; Custd refuses any other. The acting-company client option still does not apply to events.
- The dogfood event builder, the HTTP endpoint timing builder and its middleware no longer need a company either,
  and leave the field out when you give none. In PHP, pass `null` to `HttpEndpointTimingMiddleware`.
- Rust already sent events without a company, so nothing changes there.

Code that sets `companySlug` keeps working.

## Breaking changes

Custd refuses an event without `context.device.type`. Two types said it was optional and now say it is required:

- JavaScript: `EventContext.device` and its `type`. Validation already threw without them, so only the type check
  is new.
- Rust: `EventContext.device` is a `DeviceContext`, not an `Option`. Write `device: DeviceContext { .. }` in place of
  `device: Some(DeviceContext { .. })`.
