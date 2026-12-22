import type { Comment, Transport } from "@appulse/thisone";

/** Your own backend goes here. This one keeps the comments in memory. */
export function memoryTransport(): Transport {
  const comments: Comment[] = [];
  return {
    async send(input, screenshot) {
      comments.push({
        ...input,
        project: "example",
        author: "You",
        status: "open",
        claimedBy: null,
        hasScreenshot: screenshot !== null,
        createdAt: new Date().toISOString(),
        replies: [],
      });
    },
    list: async (url) => comments.filter((comment) => comment.page.url === url),
  };
}
