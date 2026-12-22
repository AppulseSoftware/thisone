import type { Comment, Transport } from "@appulse/thisone";

const KEY = "thisone-comments";

const load = (): Comment[] => JSON.parse(localStorage.getItem(KEY) ?? "[]");
const save = (comments: Comment[]) => localStorage.setItem(KEY, JSON.stringify(comments));
const change = (id: string, update: (comment: Comment) => Partial<Comment>) =>
  save(load().map((comment) => (comment.id === id ? { ...comment, ...update(comment) } : comment)));
const pageOf = (url: string) => new URL(url).pathname;

/** Keeps the comments in this browser. Another tab, or a script, can answer them there. */
export const localTransport: Transport = {
  async send(input, screenshot) {
    save([
      ...load(),
      {
        ...input,
        project: "local",
        author: "You",
        status: "open",
        claimedBy: null,
        hasScreenshot: screenshot !== null,
        createdAt: new Date().toISOString(),
        replies: [],
      },
    ]);
  },
  list: async (url) => load().filter((comment) => pageOf(comment.page.url) === pageOf(url)),
  async reply(id, body) {
    const reply = { id: crypto.randomUUID(), author: "You", body, createdAt: new Date().toISOString() };
    change(id, ({ replies }) => ({ status: "open", replies: [...replies, reply] }));
  },
  resolve: async (id) => change(id, () => ({ status: "resolved" })),
};
