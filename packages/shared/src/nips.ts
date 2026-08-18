import { z } from "zod";

export const PostTypeSchema = z.enum([
  "NOTE",
  "NIP_17_DM",
  "NIP_34_GIT",
  "NIP_35_TORRENT",
  "NIP_48_PROXY",
  "NIP_52_CALENDAR",
  "NIP_53_LIVE",
  "NIP_54_WIKI",
  "NIP_71_VIDEO",
  "NIP_7D_FORUM",
  "NIP_B0_BOOKMARK",
  "NIP_C0_CODE",
  "NIP_F4_PODCAST",
]);

export type PostType = z.infer<typeof PostTypeSchema>;

export interface NipSpecification {
  id: PostType;
  nip: string;
  name: string;
  kind: number;
  description: string;
  defaultTags: string[][];
  exampleSnippet: string;
}

export const NIP_SPECIFICATIONS: Record<PostType, NipSpecification> = {
  NOTE: {
    id: "NOTE",
    nip: "NIP-01",
    name: "Standard Text Note",
    kind: 1,
    description: "Standard plain-text microblogging note",
    defaultTags: [["client", "nostrbridge"]],
    exampleSnippet: "Hello Nostr network!",
  },
  NIP_17_DM: {
    id: "NIP_17_DM",
    nip: "NIP-17",
    name: "Private Direct Message",
    kind: 1059,
    description:
      "Encrypted NIP-17 private direct message wrapped in NIP-59 gift wrap",
    defaultTags: [["client", "nostrbridge"]],
    exampleSnippet: "Direct message: Build deployed successfully!",
  },
  NIP_34_GIT: {
    id: "NIP_34_GIT",
    nip: "NIP-34",
    name: "Git Repository / Patch",
    kind: 1617,
    description:
      "Git patches, commits, issues and code repository announcements",
    defaultTags: [
      ["client", "nostrbridge"],
      ["t", "git"],
    ],
    exampleSnippet: "Patch: Fix null pointer in auth module",
  },
  NIP_35_TORRENT: {
    id: "NIP_35_TORRENT",
    nip: "NIP-35",
    name: "Torrent File Indexing",
    kind: 2003,
    description: "Torrent indexing with magnet links and infohashes",
    defaultTags: [
      ["client", "nostrbridge"],
      ["t", "torrent"],
    ],
    exampleSnippet: "Torrent: Ubuntu 24.04 LTS ISO",
  },
  NIP_48_PROXY: {
    id: "NIP_48_PROXY",
    nip: "NIP-48",
    name: "Proxy / Bridged Event",
    kind: 1,
    description:
      "Bridged events originating from external platforms (Webhooks, RSS, GitHub, etc.)",
    defaultTags: [
      ["client", "nostrbridge"],
      ["proxy", "nostrbridge-webhook", "web"],
    ],
    exampleSnippet: "Bridged activity notification from external webhook",
  },
  NIP_52_CALENDAR: {
    id: "NIP_52_CALENDAR",
    nip: "NIP-52",
    name: "Calendar Event",
    kind: 31923,
    description: "Time-based or date-based calendar events and schedules",
    defaultTags: [
      ["client", "nostrbridge"],
      ["d", "calendar-event-id"],
    ],
    exampleSnippet: "Community Dev Call - Every Wednesday",
  },
  NIP_53_LIVE: {
    id: "NIP_53_LIVE",
    nip: "NIP-53",
    name: "Live Stream / Activity",
    kind: 30311,
    description: "Live activities, streaming broadcasts, and audio spaces",
    defaultTags: [
      ["client", "nostrbridge"],
      ["d", "live-stream-id"],
      ["status", "live"],
    ],
    exampleSnippet: "Live Stream: Building NostrBridge Workers",
  },
  NIP_54_WIKI: {
    id: "NIP_54_WIKI",
    nip: "NIP-54",
    name: "Wiki Article",
    kind: 30818,
    description: "Encyclopedia-style entries, documentation, and wiki articles",
    defaultTags: [
      ["client", "nostrbridge"],
      ["d", "wiki-article-slug"],
    ],
    exampleSnippet:
      "# Nostr Protocol Overview\nNostr is a simple, open protocol...",
  },
  NIP_71_VIDEO: {
    id: "NIP_71_VIDEO",
    nip: "NIP-71",
    name: "Video Event",
    kind: 34235,
    description:
      "Structured video events (landscape long-form or short portrait clips)",
    defaultTags: [
      ["client", "nostrbridge"],
      ["t", "video"],
    ],
    exampleSnippet: "Video: Nostr Architecture Deep Dive",
  },
  NIP_7D_FORUM: {
    id: "NIP_7D_FORUM",
    nip: "NIP-7D",
    name: "Forum Thread",
    kind: 11,
    description: "Structured discussion forum thread root",
    defaultTags: [
      ["client", "nostrbridge"],
      ["title", "Discussion Thread"],
    ],
    exampleSnippet: "What are your thoughts on NIP-98 authentication?",
  },
  NIP_B0_BOOKMARK: {
    id: "NIP_B0_BOOKMARK",
    nip: "NIP-B0",
    name: "Web Bookmark",
    kind: 39701,
    description: "Editable web bookmarks with scheme-less URI d-tags",
    defaultTags: [
      ["client", "nostrbridge"],
      ["d", "example.com/article"],
    ],
    exampleSnippet: "Bookmark: Antigravity AI Documentation",
  },
  NIP_C0_CODE: {
    id: "NIP_C0_CODE",
    nip: "NIP-C0",
    name: "Code Snippet",
    kind: 1337,
    description: "Programming code snippets with syntax highlighting tags",
    defaultTags: [
      ["client", "nostrbridge"],
      ["extension", "ts"],
    ],
    exampleSnippet: "const greeting = 'Hello Nostr';\nconsole.log(greeting);",
  },
  NIP_F4_PODCAST: {
    id: "NIP_F4_PODCAST",
    nip: "NIP-F4",
    name: "Podcast Feed / Episode",
    kind: 31337,
    description:
      "Podcasting feeds, audio episodes, and podcast author listings",
    defaultTags: [
      ["client", "nostrbridge"],
      ["t", "podcast"],
    ],
    exampleSnippet: "Podcast Episode 42: Building decentralized webhooks",
  },
};

export function getNipSpecification(postType: PostType): NipSpecification {
  return NIP_SPECIFICATIONS[postType] || NIP_SPECIFICATIONS.NOTE;
}

export function getAllNipSpecifications(): NipSpecification[] {
  return Object.values(NIP_SPECIFICATIONS);
}
