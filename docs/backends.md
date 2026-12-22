# Your own backend

There are three places to connect your own system. You can use one without the others.

| Interface | Between | Use it to |
|---|---|---|
| `Transport` | The page and your backend | Send comments to your own API |
| `CommentSource` | Your backend and the agent | Give `thisone mcp` or `thisone codex` comments from elsewhere |
| The HTTP API | Both | Replace the server, and keep the widget and the command line |

## `Transport`

From `@appulse/thisone`. Only `send` is required.

```ts
interface Transport {
  send(comment: CommentInput, screenshot: Blob | null): Promise<void>;
  /** Comments on a page, oldest first. */
  list?(url: string): Promise<Comment[]>;
  review?(id: string, decision: "approve" | "dismiss"): Promise<void>;
  reply?(id: string, body: string): Promise<void>;
  resolve?(id: string): Promise<void>;
}
```

Throw an `Error` when something fails. Its message is shown to the person. A retry has the same
`comment.id`, so use that to avoid storing it twice.

`httpTransport({ url, token, canReview })` is the one for the HTTP API below.

### Keep the ready-made widget

`@appulse/thisone-widget` is the widget with a transport of your own. Its comments and form are in an
iframe, so it takes two files. In your app:

```ts
import { mountWidget } from "@appulse/thisone-widget/page";

const widget = mountWidget({ frame: "/comments.html" });
```

And in the page at that address, which has a `<div id="root">`:

```ts
import { mountFrame } from "@appulse/thisone-widget/frame";

mountFrame({ transport, refreshMs: 4000 });
```

`widget` lets your app use it too:

| | |
|---|---|
| `compose(element)` | Opens the form about an element. It does not take the focus. |
| `draft(body)` | Puts text in the form, unless someone is writing in it. |
| `close()` | Closes the form or the list. |

[`examples/local-storage`](../examples/local-storage) keeps the comments in the browser this way. The widget
on [the product page](https://appulse.software/thisone/) is that example.

To make your own UI instead, give the transport to [`createThisone`](custom-ui.md).

## `CommentSource`

From `@appulse/thisone-cli`. Pass it to `runMcp(source)` or `runCodex(source, { thread })`.

```ts
interface CommentSource {
  list(status?: CommentStatus): Promise<Comment[]>;
  get(id: string): Promise<Comment>;
  screenshot(comment: Comment): Promise<Uint8Array | null>;
  /** Fails when another session already has the comment. */
  claim(id: string): Promise<void>;
  release(id: string): Promise<void>;
  reply(id: string, body: string): Promise<void>;
  resolve(id: string): Promise<void>;
  /** Calls `onComment` for every open comment and every new one. Returns when `signal` aborts. */
  subscribe(onComment, options?: { signal?: AbortSignal; log?: (message: string) => void }): Promise<void>;
}
```

`formatComment(comment)` turns a comment into the prompt that the built-in agents get.

## States of a comment

```
             approve            pick up              reply of the agent
 pending ───────────► open ───────────► picked_up ───────────────────► asked
    │                  ▲                    │                             │
    │ dismiss          │ release            │ resolve                     │
    ▼                  ├────────────────────┤                             │
 dismissed             │ reply of a person  ▼                             │
                       ├──────────────── resolved                         │
                       └──────────────────────────────────────────────────┘
```

- A comment of a reviewer starts as `pending`, others as `open`. A reply of a reviewer also has to be
  approved, so it makes the comment `pending`.
- People can resolve a comment in every state except `dismissed`.
- A reply is written by the agent when its `author` is null.

## HTTP API

The schemas are in `@appulse/thisone-protocol`. Requests have `Authorization: Bearer <token>`.
Errors look like `{ "error": "What went wrong" }`.

### For the page, with the session of a person

| Request | |
|---|---|
| `POST /v1/accept` | `{ invite }` → `{ token }`. Without a token. |
| `GET /v1/me` | `{ name, role }` |
| `POST /v1/comments` | Form data: `comment` (JSON of `CommentInput`) and optionally `screenshot` (PNG, at most 8 MB) |
| `GET /v1/comments?url=` | `{ comments }` of that page |
| `POST /v1/comments/:id/replies` | `{ body }` |
| `POST /v1/comments/:id/resolve` | |
| `POST /v1/comments/:id/approve`, `/dismiss` | Owners only |

### For the agent, with the token of a machine

| Request | |
|---|---|
| `POST /v1/login` | `{ code, machine }` → `{ token }`. Without a token. |
| `GET /v1/comments?project=&status=` | `{ comments }` |
| `GET /v1/comments/:id`, `/screenshot` | The comment, or its PNG |
| `POST /v1/comments/:id/claim` | Needs an `X-Thisone-Session` header. Answers 409 when another session has it. |
| `POST /v1/comments/:id/release`, `/resolve` | |
| `POST /v1/comments/:id/replies` | `{ body }` |
| `GET /v1/agent?project=` | WebSocket. Sends `{ type: "comment", comment, round }`, first for every open comment. |

`round` goes up when a comment is released or answered, so a session can tell that from one it has
already seen. A socket is closed with code 4003 when its machine is logged out.

The server also has routes for projects, invites, people and machines, which the
[command line](cli.md) uses. They are in
[`packages/server/src/index.ts`](../packages/server/src/index.ts).

### For the widget

To host the ready-made widget with this API instead of a transport, a server also needs `/thisone.js`, `/widget.js`, `/frame.js` and
`/frame`. `framePage()` in the protocol package makes that last page.
