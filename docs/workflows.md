# Durable workflows, app reviews and temporary site copies

Go, JavaScript, Python, PHP and Rust offer the same calls. JavaScript, Python and PHP call them `client.workflows`,
`client.reviews` and `client.appHosting` (`app_hosting` in Python, `workflows()` in PHP); Go uses `client.Workflows`; Rust
has them on `CustdClient`, behind the features `workflows` and `app-hosting`.

## Run work that must finish

A workflow is a list of steps. Custd calls your app for each step, retries a step that fails, and remembers where the run
is, so a deploy or a crash loses nothing.

| To do this | Call |
| --- | --- |
| Set your app's call address, and turn workflows on | `putWorkflowSettings`, then `testWorkflowSettings` |
| Read or replace the signing secret | `getWorkflowSigningSecret`, `rotateWorkflowSigningSecret` |
| Publish the steps of a workflow | `publishWorkflowDefinition` |
| Start a run | `startWorkflowRun` |
| Read a run and its steps | `getWorkflowRun`, `listWorkflowRunSteps`, `listWorkflowRuns` |
| Try a failed run again, or stop one | `retryWorkflowRun`, `cancelWorkflowRun` |
| Export or erase what is kept about a reference | `exportWorkflowData`, `eraseWorkflowReference` |

`uniqueKey` is optional: a start with the key of an unfinished run returns that run, and `started` is false. The
idempotency key only makes one start request safe to send again.

## Answer the calls

`WorkflowHandler` (`Workflows\Handler` in PHP) checks the signature with the current and the previous secret, answers
Custd's test call, and gives each step to your function. A repeated call gets the saved answer and does not run the step
again.

**Save the answers in your database.** The handler takes a small result store that you write. The in-memory store in the
SDK is for tests only: it forgets everything when your app restarts. One table is enough:

```sql
CREATE TABLE workflow_results (
  repeat_key text PRIMARY KEY,
  answer     text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- find: SELECT answer FROM workflow_results WHERE repeat_key = $1
-- save: INSERT INTO workflow_results (repeat_key, answer) VALUES ($1, $2) ON CONFLICT DO NOTHING
```

Keep a row until its run is finished. The answer is saved after your function returns. If your app stops between the two,
Custd calls the step again, so give work outside your database, such as a payment, `repeatKey` as its own idempotency key.

A step returns one answer:

| Field | Meaning |
| --- | --- |
| `output` | What the next step receives as `previousOutput`. At most 64 KB. |
| `next` | One of the `nextSteps` of the call. Needed when there are several. |
| `progress` | `done`, `total` and `message`, which people see. |
| `repeat` | Not finished: call this step again, after `afterSeconds`, with this `position`. |

To say that trying again cannot help, throw a refusal (`WorkflowRefusal`, `RefusalException` in PHP) with a reason that is
safe to show. Any other error answers 500, Custd tries again, and only your `onError` hears the cause.

### Go

```go
handler, err := custd.NewWorkflowHandler(&custd.WorkflowHandlerConfig{
    Secret:  os.Getenv("WORKFLOW_SECRET"),
    Results: store,
    Step: func(ctx context.Context, call *custd.WorkflowStepCall) (custd.WorkflowStepAnswer, error) {
        if call.StepKey != "send" {
            return custd.WorkflowStepAnswer{}, &custd.WorkflowRefusal{Reason: "Unknown step."}
        }
        return custd.WorkflowStepAnswer{Output: map[string]int{"sent": 3}}, nil
    },
})
mux.Handle("POST /custd/workflows", handler)
```

### JavaScript

```ts
const handler = new WorkflowHandler({
  secret: process.env.WORKFLOW_SECRET ?? "",
  results: store,
  step: async (call) => {
    if (call.stepKey !== "send") throw new WorkflowRefusal("Unknown step.");
    return { output: { sent: 3 } };
  },
});
// body: the raw bytes, before any JSON parser.
const answer = await handler.handle({
  signature: request.headers["x-custd-workflow-signature"],
  previousSignature: request.headers["x-custd-workflow-signature-previous"],
  body,
});
response.writeHead(answer.status, answer.headers).end(answer.body);
```

### Python

```python
def step(call: WorkflowStepCall) -> WorkflowStepAnswer:
    if call.step_key != "send":
        raise WorkflowRefusal("Unknown step.")
    return WorkflowStepAnswer(output={"sent": 3})


handler = WorkflowHandler(secret=os.environ["WORKFLOW_SECRET"], results=store, step=step)
answer = handler.handle(
    WorkflowRequest(
        signature=request.headers.get(CUSTD_WORKFLOW_SIGNATURE_HEADER),
        previous_signature=request.headers.get(CUSTD_WORKFLOW_SIGNATURE_PREVIOUS_HEADER),
        body=body,
    )
)
```

### PHP

```php
$handler = new Handler(
    secret: getenv('WORKFLOW_SECRET') ?: '',
    results: $store,
    step: static fn (StepCall $call): StepAnswer => match ($call->stepKey) {
        'send' => new StepAnswer(output: ['sent' => 3]),
        default => throw new RefusalException('Unknown step.'),
    },
);
$answer = $handler->handle(new CallRequest($signature, $rawBody, $previousSignature));
```

In Laravel, bind the `Handler` in the container and add the package's route to `routes/api.php`:

```php
Route::post('/custd/workflows', AnswerWorkflowCalls::class);
```

### Rust

```rust
let handler = WorkflowHandler::new(WorkflowHandlerConfig {
    secret,
    results: Some(Arc::new(store)),
    step: Some(Arc::new(|call: &WorkflowStepCall| match call.step_key.as_str() {
        "send" => Ok(WorkflowStepAnswer { output: Some(json!({ "sent": 3 })), ..Default::default() }),
        _ => Err(WorkflowRefusal::new("Unknown step.").into()),
    })),
    ..Default::default()
})?;
let answer = handler.handle(&WorkflowRequest { signature, previous_signature, body: &body });
```

`handle` waits for your function, so call it from a blocking task in an async server.

## Ask for a review

Declare what can be answered with `declareReviewType`, then ask with `createReview`: a reference, a fingerprint of exactly
what is reviewed, a title and the evidence. The same reference with a new fingerprint is a new review. A person decides in
Custd, or your app does with `decideReview`. `getReview`, `listReviews` and `listReviewDecisions` read them;
`exportReviews` and `eraseReviewReference` cover a person's request for their data.

Custd sends each decision to the same address, signed with the same secret. Add a `decision` function to the handler. It
may arrive twice or late, so store it by `fingerprint` and ignore one whose `decision.number` is lower than the one you
have. A handler may have a `step` function, a `decision` function or both; only `step` needs the result store.

## Copy a WordPress site for a while

`createSiteCopy` starts a private copy of a hosted WordPress site. It deletes itself after `expiresInMinutes`, 15 to 1440
and 240 when you leave it out. Read it with `siteCopy` until its `state` is `ready` and it has an `address`; `siteCopies`
lists them with your company's limit, and `deleteSiteCopy` ends one early. In Rust these are
`create_app_hosting_site_copy`, `app_hosting_site_copy`, `app_hosting_site_copies` and `delete_app_hosting_site_copy`.

**Custd refuses every create today** with `site_copy_isolation_unavailable`, because Hosting cannot yet cut a copy off
from other sites. Trying again does not help.
