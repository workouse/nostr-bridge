import React, { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { apiRequest, getFullApiUrl } from "../lib/api";
import { trackEvent } from "../lib/analytics";
import { useAuth } from "../context/AuthContext";
import {
  compileTemplate,
  evaluateCondition,
  getAllProviders,
  getProviderById,
  getAllNipSpecifications,
  getNipSpecification,
  type SigningType,
  type ActivityPreset,
  type PostType,
  type BotAccount,
} from "@nostrbridge/shared";
import {
  fetchUserNip51Lists,
  resolveUserDefaultRelays,
  type Nip51List,
  type UserRelayResolutionResult,
} from "@nostrbridge/nostr";
import {
  ArrowLeft,
  Save,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Plus,
  X,
  ShieldCheck,
  ShieldAlert,
  Code2,
  Zap,
  Terminal,
  Copy,
  Check,
  ListFilter,
  Bot,
  Mail,
  RefreshCw,
} from "lucide-react";

const DEFAULT_RELAYS = [
  "wss://relay.damus.io",
  "wss://nos.lol",
  "wss://relay.nostr.band",
  "wss://purplerelay.com",
];

export const RuleEditorPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();

  const [name, setName] = useState<string>("");
  const [providerId, setProviderId] = useState<string>("github");
  const [webhookSecret, setWebhookSecret] = useState<string>("");
  const [signingType, setSigningType] = useState<SigningType>("EPHEMERAL");
  const [nsec, setNsec] = useState<string>("");
  const [nip46BunkerUri, setNip46BunkerUri] = useState<string>("");
  const [botAccountId, setBotAccountId] = useState<string>("");
  const [userBotAccounts, setUserBotAccounts] = useState<BotAccount[]>([]);
  const [showCreateBotModal, setShowCreateBotModal] = useState<boolean>(false);
  const [newBotName, setNewBotName] = useState<string>("");
  const [creatingBot, setCreatingBot] = useState<boolean>(false);

  const [postType, setPostType] = useState<PostType>("NOTE");
  const [receiverNpub, setReceiverNpub] = useState<string>("");
  const [nip51ListId, setNip51ListId] = useState<string>("");
  const [userNip51Lists, setUserNip51Lists] = useState<Nip51List[]>([]);
  const [loadingLists, setLoadingLists] = useState<boolean>(false);
  const [userRelayResolution, setUserRelayResolution] =
    useState<UserRelayResolutionResult | null>(null);
  const [resolvingRelays, setResolvingRelays] = useState<boolean>(false);

  const [template, setTemplate] = useState<string>("");
  const [conditionFilter, setConditionFilter] = useState<string>("");
  const [targetRelays, setTargetRelays] = useState<string[]>(DEFAULT_RELAYS);
  const [customRelayInput, setCustomRelayInput] = useState<string>("");
  const [active, setActive] = useState<boolean>(true);

  // Live Testing States
  const [samplePayload, setSamplePayload] = useState<string>("");
  const [compiledPreview, setCompiledPreview] = useState<string>("");
  const [conditionEvalResult, setConditionEvalResult] = useState<boolean>(true);
  const [copiedCurl, setCopiedCurl] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(isEdit);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const providers = getAllProviders();
  const activeProvider = getProviderById(providerId);
  const allNipSpecs = getAllNipSpecifications();
  const activeNipSpec = getNipSpecification(postType);

  const [systemNip46Pubkey, setSystemNip46Pubkey] = useState<string>("");
  const [systemNip46Npub, setSystemNip46Npub] = useState<string>("");

  useEffect(() => {
    if (signingType === "NIP_46" && !systemNip46Pubkey) {
      apiRequest<{ success: boolean; pubkey: string; npub: string }>(
        "/api/v1/rules/system-nip46-pubkey",
      )
        .then((res) => {
          if (res.success) {
            setSystemNip46Pubkey(res.pubkey || "");
            setSystemNip46Npub(res.npub || "");
          }
        })
        .catch(() => {});
    }
  }, [signingType, systemNip46Pubkey]);

  // Fetch bot accounts for logged in user
  const fetchBotAccounts = (): void => {
    if (user?.pubkey) {
      apiRequest<{ success: boolean; bot_accounts: BotAccount[] }>(
        "/api/v1/bot-accounts",
      )
        .then((res) => {
          if (res.success) {
            setUserBotAccounts(res.bot_accounts || []);
          }
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    fetchBotAccounts();
  }, [user?.pubkey]);

  const handleAutoDetectRelays = (updateTargetRelays = false): void => {
    if (!user?.pubkey) return;
    setResolvingRelays(true);
    resolveUserDefaultRelays(user.pubkey)
      .then((res) => {
        setUserRelayResolution(res);
        if (updateTargetRelays && res.relays.length > 0) {
          setTargetRelays(res.relays);
        }
      })
      .catch(() => {})
      .finally(() => setResolvingRelays(false));
  };

  // Fetch NIP-51 lists & auto-detect NIP-05 + NIP-65 relays for logged in user
  useEffect(() => {
    if (user?.pubkey) {
      setLoadingLists(true);
      fetchUserNip51Lists(user.pubkey)
        .then((lists) => setUserNip51Lists(lists))
        .catch(() => setUserNip51Lists([]))
        .finally(() => setLoadingLists(false));

      // Auto-detect NIP-05 + NIP-65 relays for new rule creation
      handleAutoDetectRelays(!isEdit);
    }
  }, [user?.pubkey, isEdit]);

  const handleCreateBotAccount = async (): Promise<void> => {
    if (!newBotName.trim()) return;
    setCreatingBot(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        bot_account: BotAccount;
      }>("/api/v1/bot-accounts", {
        method: "POST",
        body: JSON.stringify({ name: newBotName.trim() }),
      });
      if (res.success && res.bot_account) {
        setUserBotAccounts((prev) => [res.bot_account, ...prev]);
        setBotAccountId(res.bot_account.id);
        setSigningType("BOT_ACCOUNT");
        setNewBotName("");
        setShowCreateBotModal(false);
      }
    } catch (err) {
      alert(
        err instanceof Error ? err.message : "Failed to create bot account",
      );
    } finally {
      setCreatingBot(false);
    }
  };

  // Default initial configuration when switching providers
  const applyProviderDefaults = (newProviderId: string): void => {
    const p = getProviderById(newProviderId);
    if (p.presets.length > 0) {
      const defaultPreset = p.presets[0];
      setTemplate(defaultPreset.template);
      setConditionFilter(defaultPreset.conditionFilter || "");
      setSamplePayload(JSON.stringify(defaultPreset.samplePayload, null, 2));
    }
  };

  useEffect(() => {
    if (isEdit && id) {
      apiRequest<{ success: boolean; rule: Record<string, unknown> }>(
        `/api/v1/rules/${id}`,
      )
        .then((res) => {
          if (res.success && res.rule) {
            const r = res.rule;
            setName(String(r.name || ""));
            const pId = String(r.provider || "github");
            setProviderId(pId);
            setWebhookSecret(r.webhook_secret ? String(r.webhook_secret) : "");
            setSigningType((r.signing_type as SigningType) || "EPHEMERAL");
            setNip46BunkerUri(
              r.nip46_bunker_uri ? String(r.nip46_bunker_uri) : "",
            );
            setBotAccountId(r.bot_account_id ? String(r.bot_account_id) : "");
            setPostType((r.post_type as PostType) || "NOTE");
            setReceiverNpub(r.receiver_npub ? String(r.receiver_npub) : "");
            setNip51ListId(r.nip51_list_id ? String(r.nip51_list_id) : "");
            setTemplate(String(r.template || ""));
            setConditionFilter(
              r.condition_filter ? String(r.condition_filter) : "",
            );
            setActive(Boolean(r.active));
            if (r.target_relays) {
              const relays =
                typeof r.target_relays === "string"
                  ? JSON.parse(r.target_relays)
                  : r.target_relays;
              setTargetRelays(Array.isArray(relays) ? relays : DEFAULT_RELAYS);
            }
            const p = getProviderById(pId);
            if (p.presets.length > 0) {
              setSamplePayload(
                JSON.stringify(p.presets[0].samplePayload, null, 2),
              );
            }
          }
        })
        .catch((err) =>
          setError(err instanceof Error ? err.message : "Failed to load rule"),
        )
        .finally(() => setLoading(false));
    } else {
      applyProviderDefaults("github");
    }
  }, [id, isEdit]);

  const handleProviderChange = (newProviderId: string): void => {
    setProviderId(newProviderId);
    applyProviderDefaults(newProviderId);
  };

  const applyPreset = (preset: ActivityPreset): void => {
    setTemplate(preset.template);
    setConditionFilter(preset.conditionFilter || "");
    setSamplePayload(JSON.stringify(preset.samplePayload, null, 2));
  };

  const insertVariable = (varPath: string): void => {
    setTemplate((prev) => `${prev} {{ ${varPath} }}`);
  };

  // Live compilation reaction
  useEffect(() => {
    try {
      if (!samplePayload.trim()) {
        setCompiledPreview("");
        setConditionEvalResult(true);
        return;
      }
      const parsed = JSON.parse(samplePayload);
      const output = compileTemplate(template, parsed);
      setCompiledPreview(output);

      const matches = evaluateCondition(conditionFilter || null, parsed);
      setConditionEvalResult(matches);
    } catch (_e) {
      setCompiledPreview("Error: Invalid JSON payload input");
      setConditionEvalResult(false);
    }
  }, [samplePayload, template, conditionFilter]);

  const getCurlSnippet = (): string => {
    const ruleUrl = getFullApiUrl(`/v1/wh/${id || "RULE_ID"}`);
    let secretHeader = "";
    if (webhookSecret) {
      const headerName =
        activeProvider.secretVerification.headerName || "X-Webhook-Secret";
      secretHeader = ` \\\n  -H "${headerName}: ${webhookSecret}"`;
    }
    let bodyJson = samplePayload;
    try {
      bodyJson = JSON.stringify(JSON.parse(samplePayload), null, 2);
    } catch (_e) {
      // keep raw string
    }
    return `curl -X POST "${ruleUrl}" \\\n  -H "Content-Type: application/json"${secretHeader} \\\n  -d '${bodyJson}'`;
  };

  const copyCurlSnippet = (): void => {
    navigator.clipboard.writeText(getCurlSnippet());
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 2000);
  };

  const toggleRelay = (relayUrl: string): void => {
    setTargetRelays((prev) =>
      prev.includes(relayUrl)
        ? prev.filter((r) => r !== relayUrl)
        : [...prev, relayUrl],
    );
  };

  const addCustomRelay = (): void => {
    if (!customRelayInput) return;
    let formatted = customRelayInput.trim();
    if (!formatted.startsWith("wss://") && !formatted.startsWith("ws://")) {
      formatted = `wss://${formatted}`;
    }
    if (!targetRelays.includes(formatted)) {
      setTargetRelays((prev) => [...prev, formatted]);
    }
    setCustomRelayInput("");
  };

  const handleSelectNip51List = (list: Nip51List): void => {
    setNip51ListId(list.id);
    if (list.relays.length > 0) {
      // Merge relays from NIP-51 relay list
      setTargetRelays((prev) => {
        const set = new Set([...prev, ...list.relays]);
        return Array.from(set);
      });
    }
  };

  const handleSave = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Rule name is required");
      return;
    }
    if (signingType === "USER_NSEC" && !nsec && !isEdit) {
      setError("nsec private key is required for USER_NSEC signing type");
      return;
    }
    if (signingType === "NIP_46" && !nip46BunkerUri.trim()) {
      setError(
        "Bunker Connection URI (bunker://...) is required for NIP-46 signing type",
      );
      return;
    }
    if (signingType === "BOT_ACCOUNT" && !botAccountId) {
      setError("Please select or create a dedicated Bot Account");
      return;
    }
    if (postType === "NIP_17_DM" && !receiverNpub.trim()) {
      setError(
        "Receiver npub or hex pubkey is required for NIP-17 DM post type",
      );
      return;
    }
    if (targetRelays.length === 0) {
      setError("At least one target relay must be selected");
      return;
    }

    setSaving(true);
    setError(null);

    const payload = {
      name,
      provider: providerId,
      webhook_secret: webhookSecret || null,
      signing_type: signingType,
      nsec: nsec || undefined,
      nip46_bunker_uri: nip46BunkerUri || null,
      bot_account_id: botAccountId || null,
      post_type: postType,
      receiver_npub: receiverNpub || null,
      nip51_list_id: nip51ListId || null,
      template,
      condition_filter: conditionFilter || null,
      target_relays: targetRelays,
      active,
    };

    try {
      if (isEdit && id) {
        await apiRequest(`/api/v1/rules/${id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        trackEvent("rule_updated", {
          rule_id: id,
          provider: providerId,
          post_type: postType,
          active,
        });
      } else {
        await apiRequest("/api/v1/rules", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        trackEvent("rule_created", {
          provider: providerId,
          post_type: postType,
          signing_type: signingType,
          active,
        });
      }
      navigate("/dashboard/rules");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save rule");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-sm text-gray-500">
        Loading rule details...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link
          to="/dashboard/rules"
          className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            {isEdit ? "Edit Webhook Rule" : "Create Webhook Rule"}
          </h2>
          <p className="text-sm text-gray-400">
            Configure provider context, secret verification, NIP post types, and
            relays.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs rounded-xl">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-8">
        {/* Step 1: Provider Selection & Basic Info */}
        <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-6 space-y-6">
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <span>1. Webhook Provider & Basic Details</span>
          </h3>

          <div className="space-y-3">
            <label className="block text-xs font-medium text-gray-300">
              Select Webhook Provider Integration
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {providers.map((p) => {
                const isSelected = p.id === providerId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleProviderChange(p.id)}
                    className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all ${
                      isSelected
                        ? "bg-purple-600/15 border-purple-500 text-white shadow-lg shadow-purple-500/10"
                        : "bg-gray-900/60 border-gray-800/80 text-gray-400 hover:bg-gray-800/50 hover:text-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold truncate">
                        {p.displayName}
                      </span>
                      {isSelected && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                      )}
                    </div>
                    <span className="text-[10px] text-gray-500 block truncate">
                      {p.category}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-gray-400 mt-1">
              {activeProvider.description}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-gray-800/60">
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1.5">
                Rule Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`e.g. ${activeProvider.displayName} Activity Sharing`}
                className="w-full px-3.5 py-2 bg-gray-900 border border-gray-800 focus:border-purple-500 rounded-xl text-sm text-gray-200 outline-none transition-colors"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1.5">
                Signing Strategy (Nostr Identity)
              </label>
              <select
                value={signingType}
                onChange={(e) => setSigningType(e.target.value as SigningType)}
                className="w-full px-3.5 py-2 bg-gray-900 border border-gray-800 focus:border-purple-500 rounded-xl text-sm text-gray-200 outline-none transition-colors"
              >
                <option value="EPHEMERAL">
                  Ephemeral (Auto-generated Bot Keypair)
                </option>
                <option value="BOT_ACCOUNT">
                  Dedicated Bot Account (Reusable Nostr Identity)
                </option>
                <option value="USER_NSEC">
                  User nsec (Encrypted at rest with AES-256)
                </option>
                <option value="NIP_46">NIP-46 Remote Signer</option>
              </select>
            </div>
          </div>

          {signingType === "BOT_ACCOUNT" && (
            <div className="p-4 bg-gray-950 border border-gray-800 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-purple-400" />
                  Select Dedicated Bot Account
                </label>
                <button
                  type="button"
                  onClick={() => setShowCreateBotModal(true)}
                  className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-xs font-medium flex items-center gap-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create New Bot Account
                </button>
              </div>

              {userBotAccounts.length > 0 ? (
                <select
                  value={botAccountId}
                  onChange={(e) => setBotAccountId(e.target.value)}
                  className="w-full px-3.5 py-2 bg-gray-900 border border-gray-800 focus:border-purple-500 rounded-xl text-sm text-gray-200 outline-none transition-colors font-mono"
                >
                  <option value="">-- Select Bot Account --</option>
                  {userBotAccounts.map((bot) => (
                    <option key={bot.id} value={bot.id}>
                      {bot.name} ({bot.bot_npub.slice(0, 16)}...
                      {bot.bot_npub.slice(-6)})
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs text-amber-300/80">
                  No bot accounts created yet. Click "+ Create New Bot Account"
                  above to generate a reusable Nostr identity for your webhooks.
                </p>
              )}
            </div>
          )}

          {signingType === "USER_NSEC" && (
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1.5">
                Nostr Private Key (nsec...)
              </label>
              <input
                type="password"
                value={nsec}
                onChange={(e) => setNsec(e.target.value)}
                placeholder={
                  isEdit
                    ? "•••••••••••••••• (Leave blank to keep existing)"
                    : "nsec1..."
                }
                className="w-full px-3.5 py-2 bg-gray-900 border border-gray-800 focus:border-purple-500 rounded-xl text-sm text-gray-200 outline-none font-mono transition-colors"
              />
            </div>
          )}

          {signingType === "NIP_46" && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-300 mb-1.5">
                  Bunker Connection URI (bunker://...)
                </label>
                <input
                  type="text"
                  value={nip46BunkerUri}
                  onChange={(e) => setNip46BunkerUri(e.target.value)}
                  placeholder="bunker://<remote-pubkey>?relay=wss://relay.nsecbunker.com&secret=<secret-token>"
                  className="w-full px-3.5 py-2 bg-gray-900 border border-gray-800 focus:border-purple-500 rounded-xl text-sm text-gray-200 outline-none font-mono transition-colors"
                />
                <p className="text-xs text-gray-400 mt-1.5">
                  Enter your remote signer connection string generated by nak
                  bunker, nsecBunker, Alby Hub, Coracle, or Amber.
                </p>
              </div>

              {systemNip46Pubkey && (
                <div className="p-4 bg-purple-500/10 border border-purple-500/20 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-purple-300">
                    <ShieldAlert className="w-4 h-4 text-purple-400" />
                    <span>NostrBridge Server Client Authorization</span>
                  </div>
                  <p className="text-xs text-gray-300">
                    Your remote signer (e.g. <code>nak bunker</code>) must
                    authorize NostrBridge's server client public key:
                  </p>
                  <div className="bg-gray-950 p-3 rounded-lg font-mono text-xs text-purple-300 break-all select-all space-y-1">
                    <div>
                      <span className="text-gray-500">Hex:</span>{" "}
                      {systemNip46Pubkey}
                    </div>
                    {systemNip46Npub && (
                      <div>
                        <span className="text-gray-500">Npub:</span>{" "}
                        {systemNip46Npub}
                      </div>
                    )}
                    <div className="pt-1.5 text-gray-400 font-sans text-[11px] border-t border-gray-800/60">
                      CLI Command:{" "}
                      <code className="text-cyan-300 select-all">
                        nak bunker -k {systemNip46Pubkey} ...
                      </code>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Step 2: NIP Post Type Selection & NIP-51 List Picker */}
        <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Code2 className="w-4 h-4 text-cyan-400" />
              <span>2. Nostr Event Post Type (NIP Specifications)</span>
            </h3>
            <span className="text-xs px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 font-mono">
              Selected: {activeNipSpec.nip} (Kind {activeNipSpec.kind})
            </span>
          </div>

          {/* NIP Post Types Selector Grid */}
          <div className="space-y-3">
            <label className="block text-xs font-medium text-gray-300">
              Select Event Post Type according to Nostr NIPs:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {allNipSpecs.map((spec) => {
                const isSelected = spec.id === postType;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => setPostType(spec.id)}
                    className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all ${
                      isSelected
                        ? "bg-cyan-600/15 border-cyan-500 text-white shadow-lg shadow-cyan-500/10"
                        : "bg-gray-900/60 border-gray-800/80 text-gray-400 hover:bg-gray-800/50 hover:text-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-bold text-cyan-300">
                        {spec.nip}
                      </span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-950 text-gray-400">
                        Kind {spec.kind}
                      </span>
                    </div>
                    <span className="text-xs font-medium text-white truncate">
                      {spec.name}
                    </span>
                    <span className="text-[10px] text-gray-500 mt-1 line-clamp-1">
                      {spec.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {postType === "NIP_17_DM" && (
            <div className="pt-4 border-t border-gray-800/80 space-y-2">
              <label className="block text-xs font-medium text-cyan-300 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-cyan-400" />
                Receiver npub / Pubkey (Required for NIP-17 Direct Message)
              </label>
              <input
                type="text"
                value={receiverNpub}
                onChange={(e) => setReceiverNpub(e.target.value)}
                placeholder="npub1... or {{body.receiver_npub}} or 64-char hex pubkey"
                className="w-full px-3.5 py-2 bg-gray-900 border border-gray-800 focus:border-cyan-500 rounded-xl text-sm text-gray-200 font-mono outline-none transition-colors"
                required
              />
              <p className="text-xs text-gray-400">
                Incoming webhooks will compile message templates into encrypted
                NIP-17 private direct messages wrapped in NIP-59 gift wrap and
                deliver them directly to this Nostr inbox.
              </p>
            </div>
          )}

          {/* NIP-51 List Discovery & Picker */}
          <div className="pt-4 border-t border-gray-800/80 space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-gray-300 flex items-center gap-1.5">
                <ListFilter className="w-3.5 h-3.5 text-purple-400" />
                Select NIP-51 List (optional)
              </label>
              {loadingLists && (
                <span className="text-[11px] text-purple-400 font-mono animate-pulse">
                  Searching Nostr relays for NIP-51 lists...
                </span>
              )}
            </div>

            {userNip51Lists.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {userNip51Lists.map((list) => {
                  const isSelected = nip51ListId === list.id;
                  return (
                    <button
                      key={list.id}
                      type="button"
                      onClick={() => handleSelectNip51List(list)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors flex items-center gap-2 ${
                        isSelected
                          ? "bg-purple-600/20 border-purple-500 text-purple-200"
                          : "bg-gray-900 border-gray-800 text-gray-300 hover:bg-gray-800"
                      }`}
                    >
                      <span>{list.title}</span>
                      <span className="text-[10px] text-gray-400 font-mono">
                        (Kind {list.kind})
                      </span>
                    </button>
                  );
                })}
                {nip51ListId && (
                  <button
                    type="button"
                    onClick={() => setNip51ListId("")}
                    className="px-2.5 py-1.5 rounded-lg bg-gray-900 border border-gray-800 text-xs text-rose-400 hover:bg-rose-900/20 transition-colors"
                  >
                    Clear Selection
                  </button>
                )}
              </div>
            ) : (
              <div className="p-3 bg-gray-950/60 border border-gray-800/80 rounded-xl text-xs text-gray-400 flex items-center justify-between">
                <span>
                  No custom NIP-51 lists found for your Nostr pubkey on relays.
                  You can also manually enter a List ID below.
                </span>
              </div>
            )}

            <input
              type="text"
              value={nip51ListId}
              onChange={(e) => setNip51ListId(e.target.value)}
              placeholder="Or enter custom NIP-51 list ID..."
              className="w-full px-3.5 py-2 bg-gray-900 border border-gray-800 focus:border-purple-500 rounded-xl text-xs text-gray-200 font-mono outline-none"
            />
          </div>
        </div>

        {/* Step 3: Webhook Security & Secret Verification */}
        <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>3. Webhook Secret & Security Verification</span>
            </h3>
            <span className="text-[11px] px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 font-mono">
              Verification Mode: {activeProvider.secretVerification.type}
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1.5">
              Webhook Secret / Signature Token (optional)
            </label>
            <input
              type="password"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              placeholder="e.g. whsec_... or secret_token"
              className="w-full px-3.5 py-2 bg-gray-900 border border-gray-800 focus:border-purple-500 rounded-xl text-sm text-gray-200 font-mono outline-none transition-colors"
            />
            <p className="text-xs text-gray-400 mt-2">
              💡 {activeProvider.secretVerification.instructions}
            </p>
          </div>
        </div>

        {/* Step 4: Payload Mapping, Presets & cURL Test Preview */}
        <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-400" />
              <span>4. Activity Template & Context Variables</span>
            </h3>
            <span className="text-xs text-gray-400">Live preview enabled</span>
          </div>

          {/* Activity Presets Buttons */}
          {activeProvider.presets.length > 0 && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-gray-300 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-400" /> Pre-built
                Activity Presets for {activeProvider.displayName}
              </label>
              <div className="flex flex-wrap gap-2">
                {activeProvider.presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="px-3 py-1.5 rounded-lg bg-purple-900/30 hover:bg-purple-900/50 border border-purple-700/50 text-xs text-purple-200 transition-colors flex items-center gap-1.5"
                  >
                    <span>{preset.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Predefined Variables Drawer */}
          <div className="p-4 bg-gray-950/70 border border-gray-800 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-cyan-400" /> Predefined{" "}
                {activeProvider.displayName} Variables
              </label>
              <span className="text-[11px] text-gray-500">
                Click variable to insert into template
              </span>
            </div>
            <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-1">
              {activeProvider.variables.map((v) => (
                <button
                  key={v.path}
                  type="button"
                  onClick={() => insertVariable(v.path)}
                  title={`${v.description} (e.g. ${v.example})`}
                  className="px-2.5 py-1 rounded-md bg-gray-900 hover:bg-gray-800 border border-gray-800 text-[11px] text-cyan-300 font-mono transition-colors flex items-center gap-1"
                >
                  <span>&#123;&#123; {v.path} &#125;&#125;</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1.5">
              Template (Handlebars syntax: &#123;&#123; path.to.key
              &#125;&#125;)
            </label>
            <textarea
              rows={4}
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              className="w-full p-3.5 bg-gray-900 border border-gray-800 focus:border-purple-500 rounded-xl text-sm text-gray-200 font-mono outline-none transition-colors"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1.5">
              Condition Filter Expression (optional, e.g. action == "created")
            </label>
            <input
              type="text"
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value)}
              placeholder='e.g. action == "published"'
              className="w-full px-3.5 py-2 bg-gray-900 border border-gray-800 focus:border-purple-500 rounded-xl text-sm text-gray-200 font-mono outline-none transition-colors"
            />
          </div>

          {/* Interactive Live Testing & cURL Box */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-gray-800">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                Sample Incoming JSON Payload ({activeProvider.displayName})
              </label>
              <textarea
                rows={7}
                value={samplePayload}
                onChange={(e) => setSamplePayload(e.target.value)}
                className="w-full p-3 bg-gray-950 border border-gray-800 rounded-xl text-xs text-gray-300 font-mono outline-none"
              />
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-gray-400">
                    Condition Evaluation
                  </label>
                  {conditionEvalResult ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Passes Condition
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 font-medium">
                      <AlertTriangle className="w-3.5 h-3.5" /> Filtered /
                      Skipped
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">
                  Compiled Nostr Event ({activeNipSpec.nip} Kind{" "}
                  {activeNipSpec.kind})
                </label>
                <div className="w-full p-3 min-h-[120px] bg-gray-950 border border-gray-800 rounded-xl text-xs text-purple-300 font-mono whitespace-pre-wrap">
                  {compiledPreview || "(Empty output)"}
                </div>
              </div>
            </div>
          </div>

          {/* cURL Command Generator Preview */}
          <div className="p-4 bg-gray-950 border border-gray-800 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-purple-300 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-purple-400" />
                Generated cURL Test Command
              </span>
              <button
                type="button"
                onClick={copyCurlSnippet}
                className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-medium rounded-md flex items-center gap-1 transition-colors"
              >
                {copiedCurl ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-300" />
                    <span>Copied!</span>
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
              {getCurlSnippet()}
            </pre>
          </div>
        </div>

        {/* Step 5: Target Relays Selection */}
        <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                <span>5. Target Nostr Relays</span>
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                NostrBridge will broadcast generated events to all target
                WebSocket relays.
              </p>
            </div>
            {user?.pubkey && (
              <button
                type="button"
                onClick={() => handleAutoDetectRelays(true)}
                disabled={resolvingRelays}
                className="px-3 py-1.5 bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-purple-200 text-xs font-medium rounded-xl flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0 self-start sm:self-auto"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-purple-400 ${
                    resolvingRelays ? "animate-spin" : ""
                  }`}
                />
                <span>
                  {resolvingRelays
                    ? "Detecting..."
                    : "Auto-Detect & Merge (NIP-05 + NIP-65)"}
                </span>
              </button>
            )}
          </div>

          {userRelayResolution && (
            <div className="p-3 bg-purple-950/30 border border-purple-500/20 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-purple-300">
                <Sparkles className="w-4 h-4 text-purple-400 shrink-0" />
                <span>
                  {userRelayResolution.source === "nip05_and_nip65" && (
                    <>
                      Auto-detected & merged NIP-05 ({userRelayResolution.nip05}
                      ) + NIP-65 relay lists.
                    </>
                  )}
                  {userRelayResolution.source === "nip05" && (
                    <>
                      Auto-detected relays from NIP-05 identifier (
                      {userRelayResolution.nip05}).
                    </>
                  )}
                  {userRelayResolution.source === "nip65" && (
                    <>Auto-detected relays from user's NIP-65 Relay List.</>
                  )}
                  {userRelayResolution.source === "fallback" && (
                    <>
                      No NIP-05 or NIP-65 custom relays found. Using default
                      system relays.
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px]">
                {userRelayResolution.nip05Relays.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-purple-900/60 border border-purple-700/50 text-purple-200">
                    NIP-05: {userRelayResolution.nip05Relays.length}
                  </span>
                )}
                {userRelayResolution.nip65Relays.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-cyan-900/60 border border-cyan-700/50 text-cyan-200">
                    NIP-65: {userRelayResolution.nip65Relays.length}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded bg-gray-900 border border-gray-800 text-gray-300">
                  Total: {userRelayResolution.relays.length}
                </span>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs font-medium text-gray-300">
              Selected Relays
            </label>
            <div className="flex flex-wrap gap-2">
              {targetRelays.map((relay) => (
                <span
                  key={relay}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-900 border border-gray-800 text-xs text-gray-200 font-mono"
                >
                  <span>{relay}</span>
                  <button
                    type="button"
                    onClick={() => toggleRelay(relay)}
                    className="text-gray-400 hover:text-rose-400"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="flex gap-2 max-w-md">
            <input
              type="text"
              value={customRelayInput}
              onChange={(e) => setCustomRelayInput(e.target.value)}
              placeholder="wss://custom-relay.example.com"
              className="flex-1 px-3.5 py-2 bg-gray-900 border border-gray-800 focus:border-purple-500 rounded-xl text-xs text-gray-200 font-mono outline-none"
            />
            <button
              type="button"
              onClick={addCustomRelay}
              className="px-3 py-2 bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-medium rounded-xl flex items-center gap-1 transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Add Relay
            </button>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center justify-end gap-3">
          <Link
            to="/dashboard/rules"
            className="px-5 py-2.5 bg-gray-900 hover:bg-gray-800 text-gray-300 text-sm font-medium rounded-xl border border-gray-800 transition-colors"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium rounded-xl shadow-lg shadow-purple-600/20 flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>
              {saving ? "Saving..." : isEdit ? "Update Rule" : "Create Rule"}
            </span>
          </button>
        </div>
      </form>

      {/* Create Bot Account Modal */}
      {showCreateBotModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111827] border border-gray-800 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Bot className="w-5 h-5 text-purple-400" />
                Create Dedicated Bot Account
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateBotModal(false)}
                className="text-gray-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-gray-300">
              Generates a dedicated, reusable Nostr keypair for your webhook
              runners. You can assign this same bot identity across multiple
              rules simultaneously.
            </p>
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1.5">
                Bot Account Name / Label
              </label>
              <input
                type="text"
                value={newBotName}
                onChange={(e) => setNewBotName(e.target.value)}
                placeholder="e.g. GitHub Deploy Bot"
                className="w-full px-3.5 py-2 bg-gray-900 border border-gray-800 focus:border-purple-500 rounded-xl text-sm text-gray-200 outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateBotModal(false)}
                className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-medium rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateBotAccount}
                disabled={creatingBot || !newBotName.trim()}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-medium rounded-xl shadow-lg shadow-purple-600/20 transition-colors disabled:opacity-50"
              >
                {creatingBot ? "Generating Keypair..." : "Generate Bot Account"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
