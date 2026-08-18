import React, { useState } from "react";
import { ArrowRight, Code2, Sparkles, Check } from "lucide-react";

interface Preset {
  id: string;
  name: string;
  sourceJson: object;
  template: string;
  eventKind: number;
  outputEvent: {
    id: string;
    pubkey: string;
    created_at: number;
    kind: number;
    tags: string[][];
    content: string;
    sig: string;
  };
}

const presets: Preset[] = [
  {
    id: "github",
    name: "GitHub Release",
    sourceJson: {
      action: "published",
      release: {
        tag_name: "v2.4.0",
        name: "v2.4.0 - Monorepo Launch",
        body: "Features include Cloudflare D1 migrations and NIP-57 Zap billing.",
        html_url: "https://github.com/org/repo/releases/tag/v2.4.0",
      },
      repository: {
        full_name: "nostrbridge/core",
      },
    },
    template:
      "🚀 New Release {{ payload.repository.full_name }} {{ payload.release.tag_name }}\n\n{{ payload.release.body }}\n\nRelease Link: {{ payload.release.html_url }}",
    eventKind: 1,
    outputEvent: {
      id: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      pubkey:
        "82341f882b6eabcd1234567890abcdef1234567890abcdef1234567890abcdef",
      created_at: 1721692800,
      kind: 1,
      tags: [
        ["t", "github"],
        ["t", "release"],
        ["r", "https://github.com/nostrbridge/core/releases/tag/v2.4.0"],
      ],
      content:
        "🚀 New Release nostrbridge/core v2.4.0\n\nFeatures include Cloudflare D1 migrations and NIP-57 Zap billing.\n\nRelease Link: https://github.com/org/repo/releases/tag/v2.4.0",
      sig: "4a12bc90...8ef921",
    },
  },
  {
    id: "stripe",
    name: "Stripe Charge",
    sourceJson: {
      type: "charge.succeeded",
      data: {
        object: {
          amount: 1000,
          currency: "usd",
          description: "Premium NostrBridge Tier Upgrade",
          customer_email: "satoshi@nakamoto.xyz",
        },
      },
    },
    template:
      "⚡ Payment Received: ${{ payload.data.object.amount / 100 }} {{ payload.data.object.currency | uppercase }}\n\nItem: {{ payload.data.object.description }}",
    eventKind: 1,
    outputEvent: {
      id: "7b9c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c",
      pubkey:
        "82341f882b6eabcd1234567890abcdef1234567890abcdef1234567890abcdef",
      created_at: 1721693000,
      kind: 1,
      tags: [
        ["t", "stripe"],
        ["t", "payment"],
        ["amount", "1000"],
      ],
      content:
        "⚡ Payment Received: $10 USD\n\nItem: Premium NostrBridge Tier Upgrade",
      sig: "9f8e7d6c...1a2b3c",
    },
  },
  {
    id: "rss",
    name: "RSS / Blog Article",
    sourceJson: {
      title: "Understanding NIP-46 Remote Signing Bunkers",
      link: "https://bridge.workouse.com/docs/rss-custom",
      author: "Delirehberi",
      summary:
        "A deep dive into remote key custody and delegated signature events.",
    },
    template:
      "📰 New Article: {{ payload.title }}\n\nBy {{ payload.author }}\n{{ payload.summary }}\n\nRead more: {{ payload.link }}",
    eventKind: 30023,
    outputEvent: {
      id: "1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b",
      pubkey:
        "82341f882b6eabcd1234567890abcdef1234567890abcdef1234567890abcdef",
      created_at: 1721693200,
      kind: 30023,
      tags: [
        ["title", "Understanding NIP-46 Remote Signing Bunkers"],
        ["t", "nostr"],
        ["t", "nip46"],
      ],
      content:
        "📰 New Article: Understanding NIP-46 Remote Signing Bunkers\n\nBy Delirehberi\nA deep dive into remote key custody and delegated signature events.\n\nRead more: https://bridge.workouse.com/docs/rss-custom",
      sig: "3c2b1a0f...9e8d7c",
    },
  },
  {
    id: "nip17_dm",
    name: "NIP-17 Private DM",
    sourceJson: {
      event: "server_alert",
      service: "Database Backup Worker",
      status: "SUCCESS",
      receiver_npub: "npub180c0f...s99p",
      details: "Automated snapshot completed in 420ms (Size: 1.2 GB)",
    },
    template:
      "🚨 Alert: {{ payload.service }} status is {{ payload.status }}\n\nDetails: {{ payload.details }}",
    eventKind: 1059,
    outputEvent: {
      id: "75201c3d4474b547213a1adeb03c605f885df72c963a504b873c44971f362652",
      pubkey:
        "e6bf9594130b71063a621b7999a5a6b7a7b7e6e5e2d99c775e0312a84875d252",
      created_at: 1721693400,
      kind: 1059,
      tags: [
        [
          "p",
          "3164be9e149794411a944373a1777000fe6b7db2475b66dca7fd66b2623b2b27",
        ],
      ],
      content:
        "Ar1h//XTpNPN0Lthx/cXRM7RwjZE0oeagf1RWA3F0Gg968dFim7UMvhV+Ji8wvclUqw4qx/Em5sr9OlLFAy9HNa4i89NYdb5Qu+R3q...",
      sig: "0efb75eed593e213334410d1c2e724490c9a1f0bb754e6699a52f78a3bda3c9464bd7aa95d865889dd867419c144bb7e18dd4c10965d82422f1aca1d40a67a30",
    },
  },
];

export const WebhookPreview: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string>("github");
  const activePreset = presets.find((p) => p.id === selectedId) || presets[0];

  return (
    <div className="py-20 bg-brand-dark">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-12 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/20 text-xs font-semibold text-purple-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Interactive Live Demo</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Payload to Nostr Event Transformation
          </h2>
          <p className="text-slate-400 text-base">
            Select a sample webhook source to preview how NostrBridge extracts
            payload fields and formats signed Nostr events.
          </p>
        </div>

        {/* Preset selector tabs */}
        <div className="flex justify-center gap-3 mb-8">
          {presets.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelectedId(p.id)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                selectedId === p.id
                  ? "bg-brand-accent text-white shadow-lg shadow-brand-accent/25"
                  : "glass-panel text-slate-400 hover:text-white"
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        {/* Code comparison side-by-side */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Incoming Raw Webhook JSON */}
          <div className="lg:col-span-6 glass-panel p-5 rounded-2xl border border-brand-border/80 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-brand-border/60">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-400 flex items-center gap-2">
                  <Code2 className="w-4 h-4" />
                  Incoming POST Webhook Payload
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  application/json
                </span>
              </div>
              <pre className="mt-4 p-4 rounded-xl bg-brand-dark/90 text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed border border-brand-border/40">
                {JSON.stringify(activePreset.sourceJson, null, 2)}
              </pre>
            </div>

            {/* Template snippet */}
            <div className="p-3 rounded-lg bg-brand-card/70 border border-brand-border/50 text-xs font-mono">
              <span className="text-slate-400 font-sans text-[11px] block mb-1">
                Configured Liquid Template:
              </span>
              <span className="text-brand-accent">{activePreset.template}</span>
            </div>
          </div>

          {/* Middle indicator */}
          <div className="hidden lg:flex lg:col-span-1 items-center justify-center">
            <div className="w-10 h-10 rounded-full bg-brand-accent/20 border border-brand-accent/40 text-brand-accent flex items-center justify-center shadow-lg">
              <ArrowRight className="w-5 h-5" />
            </div>
          </div>

          {/* Right: Signed Nostr Event JSON */}
          <div className="lg:col-span-5 glass-panel p-5 rounded-2xl border border-brand-border/80 space-y-4 glow-purple">
            <div className="flex items-center justify-between pb-3 border-b border-brand-border/60">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-2">
                <Check className="w-4 h-4" />
                Signed Nostr Event (Kind {activePreset.eventKind})
              </span>
              <span className="text-[11px] font-mono text-brand-accent">
                NIP-01 Ready
              </span>
            </div>
            <pre className="p-4 rounded-xl bg-brand-dark/90 text-xs font-mono text-emerald-300 overflow-x-auto leading-relaxed border border-brand-border/40">
              {JSON.stringify(activePreset.outputEvent, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
