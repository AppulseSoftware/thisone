import type { Comment, CommentInput } from "@appulse/thisone-protocol";

/** Where comments go. Implement this to use your own backend. */
export interface Transport {
  send(comment: CommentInput, screenshot: Blob | null): Promise<void>;
  /** Comments on a page, oldest first. Leave it out if the backend cannot return them. */
  list?(url: string): Promise<Comment[]>;
  /** Lets a pending comment through to the agent, or drops it. Only for people who may do that. */
  review?(id: string, decision: "approve" | "dismiss"): Promise<void>;
  /** Answers the agent, which then continues with the comment. Also when it was done already. */
  reply?(id: string, body: string): Promise<void>;
  /** Marks a comment as done. */
  resolve?(id: string): Promise<void>;
}

export class TransportError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Uses a Thisone server, or any backend with the same HTTP API. */
export function httpTransport(options: {
  url: string;
  token: string;
  canReview?: boolean;
}): Transport {
  const request = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(new URL(path, options.url), {
      ...init,
      headers: {
        Authorization: `Bearer ${options.token}`,
        ...(typeof init.body === "string" && { "Content-Type": "application/json" }),
      },
    });
    if (response.ok) return response;
    const { error } = (await response.json().catch(() => ({}))) as { error?: string };
    throw new TransportError(error ?? `The server answered ${response.status}`, response.status);
  };

  const post = async (id: string, action: string, body?: unknown) => {
    const path = `/v1/comments/${encodeURIComponent(id)}/${action}`;
    await request(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
  };

  return {
    async send(comment, screenshot) {
      const form = new FormData();
      form.set("comment", JSON.stringify(comment));
      if (screenshot) form.set("screenshot", screenshot, "screenshot.png");
      await request("/v1/comments", { method: "POST", body: form });
    },
    async list(url) {
      const response = await request(`/v1/comments?url=${encodeURIComponent(url)}`);
      return ((await response.json()) as { comments: Comment[] }).comments;
    },
    reply: (id, body) => post(id, "replies", { body }),
    resolve: (id) => post(id, "resolve"),
    ...(options.canReview && { review: post }),
  };
}
