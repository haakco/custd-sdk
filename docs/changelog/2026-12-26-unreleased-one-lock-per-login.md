# Unreleased: one lock per stored login, and live updates that recover

## Native sign-in (Go, JavaScript, PHP, Python and Rust)

- Signing out during a token refresh stays signed out. Before, the refresh put the old login back.
- Sessions and processes that share a login take turns, through a lock file in `~/.custd/sign-in-locks`. The lock is
  not held while a person signs in, ends when its holder dies, and is waited for at most a minute.
- Without a usable lock file, such as in a read-only home directory, sessions of one process still take turns.
- JavaScript on Linux uses the `flock` command for this file. Without that command it locks inside the process only.
- Two saves at once no longer damage a large credential, also when one of them comes from v3.203.0.
- Every language stores and reads the same format, and still reads the earlier ones. A credential that cannot be read
  counts as signed out. An earlier version cannot always read a login saved by this one: Rust reports an error until
  the person signs out, and JavaScript does not see that the token expired.
- A custom token store can offer the lock too: `LockAccount` (Go), `lockAccount` (JavaScript, PHP) or `lock_account`
  (Python, Rust).
- PHP: `FileNativeTokenStore` replaces its file at once, so a read during a write no longer looks signed out. It keeps
  its lock files beside the token file.
- Go and JavaScript: a callback with a wrong state no longer ends a browser sign-in.
- Go and Rust: device sign-in uses the endpoint the app publishes.
- JavaScript: the process no longer stays alive for the rest of the sign-in timeout.
- Rust: `Debug` output of stored tokens and realtime grants no longer shows them.

## App channel push (JavaScript, React and Rust)

- A connection that never answers is replaced after 15 seconds. Rust also replaces one that is silent for two and a
  half heartbeats; a browser does not show heartbeats to the page.
- A grant request that fails, throws or takes longer than 15 seconds is tried again and holds up no other channel.
- After `subscription_limit` the client keeps its grant and waits two to five minutes.
- Rust: `RealtimeChannelSubscriber::state()` and `state_changes()` say whether changes are arriving, as
  `RealtimeChannelState`. Unread changes no longer block heartbeats or `close()`; past 64 the newest replaces the one
  before it.
- JavaScript: a client subscribes at most as many channels as the server allows. The others poll until a place frees up.
- JavaScript and React: a load that takes longer than `loadTimeoutMs`, 30 seconds by default, is aborted and tried
  again. `onChange` gets an `AbortSignal` as its second argument. A failed load is retried from the poll interval, also
  while push is live.
