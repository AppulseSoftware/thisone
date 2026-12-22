import type { Comment, CommentStatus } from "@appulse/thisone";
import { useThisone } from "@appulse/thisone-react";
import { Button } from "@ui-sdk/react/button";
import { Textarea } from "@ui-sdk/react/textarea";
import { ArrowUp, Check, LocateFixed, Reply as ReplyIcon, SquareTerminal, X } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import type { PageConnection } from "./page-connection.js";

export const STATUS_LABELS: Record<CommentStatus, string> = {
  pending: "Waiting for approval",
  open: "Waiting for an agent",
  picked_up: "In progress",
  asked: "Needs your reply",
  resolved: "Resolved",
  dismissed: "Dismissed",
};

/** The comments on this page, newest first. */
export function Comments({ page }: { page: PageConnection }) {
  const { comments, commentsError } = useThisone();
  if (commentsError) {
    return (
      <div className="comments">
        <p className="error">Could not load the comments. {commentsError}</p>
      </div>
    );
  }
  if (comments.length === 0) {
    return <p className="empty">No comments on this page yet. Press Comment and point at what should change.</p>;
  }
  return (
    <ul className="list">
      {comments.toReversed().map((comment) => (
        <CommentItem key={comment.id} comment={comment} page={page} />
      ))}
    </ul>
  );
}

/** One comment, next to its pin. The page keeps what it is about in the spotlight. */
export function Thread({ comment, page, onClose }: { comment: Comment; page: PageConnection; onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    addEventListener("keydown", onKeyDown);
    return () => removeEventListener("keydown", onKeyDown);
  }, [onClose]);
  return (
    <ul className="thread">
      <CommentItem comment={comment} page={page} onClose={onClose} />
    </ul>
  );
}

function CommentItem(props: { comment: Comment; page: PageConnection; onClose?: () => void }) {
  const { comment, page, onClose } = props;
  const { review, reply, resolve } = useThisone();
  const { id, status, author, createdAt, body, elements, replies, thread } = comment;
  const [isReplying, setReplying] = useState(false);
  const isDeciding = review !== null && status === "pending";
  const showsForm = reply !== null && (isReplying || status === "asked");
  const point = (isOn: boolean, scroll = false) =>
    page.send({ type: "show", selectors: isOn ? elements.map((element) => element.selector) : null, scroll });

  return (
    <li
      className="comment"
      data-status={status}
      onPointerEnter={onClose ? undefined : () => point(true)}
      onPointerLeave={onClose ? undefined : () => point(false)}
    >
      <StatusIcon status={status} />
      <div className="comment-main">
        <p className="comment-body">{body}</p>
        <p className="meta">
          {author} · {STATUS_LABELS[status]} · {ageOf(createdAt)}
        </p>
        {replies.map((reply) => (
          <p key={reply.id} className="reply" data-agent={reply.author === null ? "" : undefined}>
            <span className="by">{reply.author ?? thread?.agent ?? "Agent"}</span>
            {reply.body}
          </p>
        ))}
        {isDeciding && (
          <div className="decide">
            <Action className="primary small" run={() => review(id, "approve")}>
              Send to agent
            </Action>
            <Action className="ghost small" run={() => review(id, "dismiss")}>
              Dismiss
            </Action>
          </div>
        )}
        {showsForm && (
          <ReplyForm
            isRequested={status === "asked" && !isReplying}
            send={async (text) => {
              await reply(id, text);
              setReplying(false);
            }}
            onCancel={() => setReplying(false)}
          />
        )}
        {!isDeciding && status !== "dismissed" && (
          <div className="tools">
            {reply && !showsForm && (
              <button type="button" className="tool" onClick={() => setReplying(true)}>
                <ReplyIcon aria-hidden />
                Reply
              </button>
            )}
            {resolve && status !== "resolved" && (
              <Action className="tool" run={() => resolve(id)}>
                <Check aria-hidden />
                Mark as done
              </Action>
            )}
            {thread?.command && <CopyCommand command={thread.command} />}
          </div>
        )}
      </div>
      {onClose ? (
        <button type="button" className="locate close" aria-label="Close" onClick={onClose}>
          <X aria-hidden />
        </button>
      ) : (
        <button
          type="button"
          className="locate"
          aria-label="Show on the page"
          onClick={() => point(true, true)}
          onBlur={() => point(false)}
        >
          <LocateFixed aria-hidden />
        </button>
      )}
    </li>
  );
}

/** Goes to the agent's thread about this comment. */
function ReplyForm(props: {
  /** The agent asked for it, so it is there without a click and does not take the focus. */
  isRequested: boolean;
  send: (text: string) => Promise<void>;
  onCancel: () => void;
}) {
  const { isRequested, send, onCancel } = props;
  const [isSending, setSending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const text = String(new FormData(form).get("reply")).trim();
    if (!text || isSending) return;
    setSending(true);
    setError(null);
    try {
      await send(text);
      form.reset();
    } catch (failure) {
      setError(failure);
    }
    setSending(false);
  };
  return (
    <form className="reply-form" onSubmit={onSubmit} onKeyDown={(event) => event.key === "Escape" && onCancel()}>
      <Textarea
        name="reply"
        className="reply-body"
        aria-label="Reply"
        placeholder="Reply"
        required
        maxLength={10_000}
        rows={1}
        autoFocus={!isRequested}
        autoResize
        submitShortcut="mod+enter"
      />
      <Button type="submit" className="reply-send" aria-label="Send reply" disabled={isSending} focusableWhenDisabled>
        <ArrowUp aria-hidden />
      </Button>
      <ErrorText error={error} />
    </form>
  );
}

/** Lets people go on with the agent's thread in their terminal. */
function CopyCommand({ command }: { command: string }) {
  const [isCopied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(command);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <Action className="tool" title={`Copy: ${command}`} run={copy}>
      {isCopied ? <Check aria-hidden /> : <SquareTerminal aria-hidden />}
      {isCopied ? "Copied" : "Terminal"}
    </Action>
  );
}

/** Stays pending until `run` is done, and says so when that went wrong. */
function Action(props: { className: string; title?: string; run: () => Promise<void>; children: ReactNode }) {
  const { run, children, ...rest } = props;
  return (
    <Button
      {...rest}
      onClick={run}
      render={(button, { error }) => (
        <>
          <button {...button}>{children}</button>
          <ErrorText error={error} />
        </>
      )}
    />
  );
}

function ErrorText({ error }: { error: unknown }) {
  if (error === null || error === undefined) return null;
  return (
    <p role="alert" className="error">
      {error instanceof Error ? error.message : String(error)}
    </p>
  );
}

function StatusIcon({ status }: { status: CommentStatus }) {
  return (
    <span className="status" data-status={status} aria-hidden>
      {status === "resolved" && <Check />}
      {status === "dismissed" && <X />}
    </span>
  );
}

const UNITS = [
  ["d", 86_400],
  ["h", 3600],
  ["m", 60],
] as const;

function ageOf(date: string): string {
  const seconds = (Date.now() - Date.parse(date)) / 1000;
  const [unit, size] = UNITS.find(([, size]) => seconds >= size) ?? [];
  return unit ? `${Math.floor(seconds / size)}${unit}` : "now";
}
