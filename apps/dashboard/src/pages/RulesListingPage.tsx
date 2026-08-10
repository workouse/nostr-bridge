import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest, getFullApiUrl } from "../lib/api";
import { trackEvent } from "../lib/analytics";
import type { Rule } from "@nostrbridge/shared";
import {
  getProviderById,
  getNipSpecification,
  type PostType,
} from "@nostrbridge/shared";
import {
  Webhook,
  Plus,
  Copy,
  Check,
  Edit2,
  Trash2,
  Shield,
  Radio,
  Key,
  Lock,
  Terminal,
  ChevronDown,
  ChevronUp,
  Bot,
} from "lucide-react";

export const RulesListingPage: React.FC = () => {
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedCurlId, setCopiedCurlId] = useState<string | null>(null);
  const [expandedCurlId, setExpandedCurlId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchRules = async (): Promise<void> => {
    setLoading(true);
    try {
      const res = await apiRequest<{ success: boolean; rules: Rule[] }>(
        "/api/v1/rules",
      );
      if (res.success) {
        setRules(res.rules || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load rules");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRules();
  }, []);

  const copyWebhookUrl = (ruleId: string): void => {
    const url = getFullApiUrl(`/v1/wh/${ruleId}`);
    navigator.clipboard.writeText(url);
    setCopiedId(ruleId);
    trackEvent("webhook_url_copied", { rule_id: ruleId });
    setTimeout(() => setCopiedId(null), 2000);
  };

  const getCurlCommand = (rule: Rule): string => {
    const url = getFullApiUrl(`/v1/wh/${rule.id}`);
    const provider = getProviderById(rule.provider || "custom");
    const sample =
      provider.presets.length > 0
        ? provider.presets[0].samplePayload
        : { message: "Test payload from cURL", timestamp: Date.now() };

    let secretHeader = "";
    if (rule.webhook_secret) {
      secretHeader = ` \\\n  -H "X-Webhook-Secret: ${rule.webhook_secret}"`;
    }

    return `curl -X POST "${url}" \\\n  -H "Content-Type: application/json"${secretHeader} \\\n  -d '${JSON.stringify(sample, null, 2)}'`;
  };

  const copyCurlCommand = (rule: Rule): void => {
    const cmd = getCurlCommand(rule);
    navigator.clipboard.writeText(cmd);
    setCopiedCurlId(rule.id);
    trackEvent("curl_command_copied", { rule_id: rule.id });
    setTimeout(() => setCopiedCurlId(null), 2000);
  };

  const handleDeleteRule = async (ruleId: string): Promise<void> => {
    if (!confirm("Are you sure you want to delete this webhook rule?")) return;
    setDeletingId(ruleId);
    try {
      await apiRequest(`/api/v1/rules/${ruleId}`, { method: "DELETE" });
      setRules((prev) => prev.filter((r) => r.id !== ruleId));
      trackEvent("rule_deleted", { rule_id: ruleId });
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete rule");
    } finally {
      setDeletingId(null);
    }
  };

  const toggleRuleActive = async (rule: Rule): Promise<void> => {
    const updatedActive = !rule.active;
    try {
      await apiRequest(`/api/v1/rules/${rule.id}`, {
        method: "PUT",
        body: JSON.stringify({ active: updatedActive }),
      });
      trackEvent("rule_toggled", { rule_id: rule.id, active: updatedActive });
      setRules((prev) =>
        prev.map((r) =>
          r.id === rule.id ? { ...r, active: updatedActive } : r,
        ),
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to toggle rule state");
    }
  };

  const getSigningBadge = (signingType: string): JSX.Element => {
    switch (signingType) {
      case "EPHEMERAL":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 text-xs">
            <Radio className="w-3 h-3" /> Ephemeral Bot Key
          </span>
        );
      case "BOT_ACCOUNT":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-purple-500/10 text-purple-300 border border-purple-500/20 text-xs">
            <Bot className="w-3 h-3 text-purple-400" /> Dedicated Bot Account
          </span>
        );
      case "USER_NSEC":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-purple-500/10 text-purple-300 border border-purple-500/20 text-xs">
            <Key className="w-3 h-3" /> Encrypted Nsec
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 text-xs">
            <Shield className="w-3 h-3" /> NIP-46 Remote
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            Webhook Rules
          </h2>
          <p className="text-sm text-gray-400">
            Configure incoming HTTP webhooks and map raw JSON payloads into
            Nostr events.
          </p>
        </div>
        <Link
          to="/dashboard/rules/new"
          className="px-4 py-2.5 bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium rounded-xl shadow-lg shadow-purple-600/20 flex items-center gap-2 transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Rule</span>
        </Link>
      </div>

      {error && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs rounded-xl">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-sm text-gray-500">
          Loading rules...
        </div>
      ) : rules.length === 0 ? (
        <div className="p-12 text-center space-y-4 bg-[#111827]/40 border border-gray-800 rounded-2xl">
          <div className="w-12 h-12 rounded-full bg-purple-500/10 text-purple-400 flex items-center justify-center mx-auto">
            <Webhook className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-white">
              No Webhook Rules Found
            </h3>
            <p className="text-xs text-gray-400 max-w-md mx-auto mt-1">
              You haven't created any webhook rules yet. Click below to setup
              your first endpoint.
            </p>
          </div>
          <Link
            to="/dashboard/rules/new"
            className="inline-flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-medium rounded-xl transition-colors"
          >
            <Plus className="w-4 h-4" /> Create Rule Now
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {rules.map((rule) => {
            const relaysList =
              typeof rule.target_relays === "string"
                ? JSON.parse(rule.target_relays)
                : rule.target_relays;

            const nipSpec = getNipSpecification(
              (rule.post_type as PostType) || "NOTE",
            );
            const isCurlExpanded = expandedCurlId === rule.id;

            return (
              <div
                key={rule.id}
                className="bg-[#111827]/70 border border-gray-800 hover:border-gray-700/80 rounded-2xl p-6 transition-all duration-150 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-white tracking-tight">
                        {rule.name}
                      </h3>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20 text-xs font-medium">
                        {getProviderById(rule.provider || "custom").displayName}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 text-xs font-medium">
                        {nipSpec.nip}: {nipSpec.name} (Kind {nipSpec.kind})
                      </span>
                      {rule.webhook_secret && (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 text-[11px]"
                          title="Webhook secret verification active"
                        >
                          <Lock className="w-3 h-3" /> Secret Protected
                        </span>
                      )}
                      {getSigningBadge(rule.signing_type)}
                    </div>
                    <p className="text-xs text-gray-400 font-mono">
                      Target Relays:{" "}
                      {Array.isArray(relaysList) ? relaysList.length : 0}{" "}
                      relay(s)
                    </p>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-auto">
                    {/* Active Switch Toggle */}
                    <button
                      onClick={() => toggleRuleActive(rule)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        rule.active ? "bg-purple-600" : "bg-gray-800"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          rule.active ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>

                    {/* Edit button */}
                    <Link
                      to={`/dashboard/rules/${rule.id}/edit`}
                      className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors"
                      title="Edit rule"
                    >
                      <Edit2 className="w-4 h-4" />
                    </Link>

                    {/* Delete button */}
                    <button
                      onClick={() => handleDeleteRule(rule.id)}
                      disabled={deletingId === rule.id}
                      className="p-2 text-gray-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                      title="Delete rule"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Webhook Endpoint Bar */}
                <div className="bg-gray-900/90 border border-gray-800/80 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="truncate text-gray-300 font-mono flex-1 min-w-[200px]">
                    <span className="text-gray-500">POST </span>
                    {getFullApiUrl(`/v1/wh/${rule.id}`)}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() =>
                        setExpandedCurlId(isCurlExpanded ? null : rule.id)
                      }
                      className="px-3 py-1.5 bg-purple-950/60 hover:bg-purple-900/80 text-purple-300 border border-purple-800/60 rounded-lg font-medium flex items-center gap-1.5 transition-colors"
                    >
                      <Terminal className="w-3.5 h-3.5" />
                      <span>cURL Test</span>
                      {isCurlExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      onClick={() => copyWebhookUrl(rule.id)}
                      className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-lg font-medium flex items-center gap-1.5 transition-colors"
                    >
                      {copiedId === rule.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy URL</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Expandable cURL Code Box */}
                {isCurlExpanded && (
                  <div className="bg-gray-950 border border-purple-900/50 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-purple-300 flex items-center gap-1.5">
                        <Terminal className="w-3.5 h-3.5 text-purple-400" />
                        cURL Terminal Command (Copy & Run to Test Endpoint)
                      </span>
                      <button
                        onClick={() => copyCurlCommand(rule)}
                        className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors"
                      >
                        {copiedCurlId === rule.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-300" />
                            <span>Copied Command!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy cURL</span>
                          </>
                        )}
                      </button>
                    </div>

                    <pre className="p-3 bg-gray-900 border border-gray-800 rounded-lg text-xs font-mono text-cyan-300 overflow-x-auto whitespace-pre">
                      {getCurlCommand(rule)}
                    </pre>

                    <p className="text-[11px] text-gray-400">
                      💡 Paste this command directly into your bash/zsh terminal
                      or API client (Postman/Insomnia) to simulate an incoming
                      webhook payload.
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
