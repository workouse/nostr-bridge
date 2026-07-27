import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { trackEvent } from "../lib/analytics";
import { fetchUserNip51Lists, type Nip51List } from "@nostrbridge/nostr";
import {
  User as UserIcon,
  Copy,
  Check,
  Zap,
  Shield,
  ListFilter,
  Layers,
  Calendar,
  Radio,
} from "lucide-react";

export const ProfilePage: React.FC = () => {
  const { user, userProfile } = useAuth();
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [nip51Lists, setNip51Lists] = useState<Nip51List[]>([]);
  const [loadingLists, setLoadingLists] = useState<boolean>(true);

  useEffect(() => {
    if (user?.pubkey) {
      setLoadingLists(true);
      fetchUserNip51Lists(user.pubkey)
        .then((lists) => setNip51Lists(lists))
        .catch(() => setNip51Lists([]))
        .finally(() => setLoadingLists(false));
    }
  }, [user?.pubkey]);

  const copyToClipboard = (text: string, fieldName: string): void => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    trackEvent("profile_field_copied", { field: fieldName });
    setTimeout(() => setCopiedField(null), 2000);
  };

  const getTierBadgeClass = (tier?: string): string => {
    switch (tier) {
      case "PREMIUM":
        return "bg-purple-500/20 text-purple-300 border-purple-500/40";
      case "PAY_GO":
        return "bg-amber-500/20 text-amber-300 border-amber-500/40";
      default:
        return "bg-gray-800 text-gray-300 border-gray-700";
    }
  };

  const formattedCreatedDate = user?.created_at
    ? new Date(user.created_at).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "N/A";

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Page Header */}
      <div>
        <h2 className="text-xl font-bold text-white tracking-tight">
          User Profile
        </h2>
        <p className="text-sm text-gray-400">
          Nostr Identity, Account Credentials, Usage Metrics, and NIP-51 Lists.
        </p>
      </div>

      {/* Main Profile Header Card */}
      <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-6 relative overflow-hidden space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
          {userProfile?.picture ? (
            <img
              src={userProfile.picture}
              alt="Profile avatar"
              className="w-20 h-20 rounded-2xl object-cover border-2 border-purple-500/40 shadow-lg shadow-purple-500/10 shrink-0"
            />
          ) : (
            <div className="w-20 h-20 rounded-2xl bg-purple-600/15 border-2 border-purple-500/30 flex items-center justify-center text-purple-400 shrink-0">
              <UserIcon className="w-10 h-10" />
            </div>
          )}

          <div className="space-y-1.5 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-2xl font-bold text-white tracking-tight">
                {userProfile?.name
                  ? `@${userProfile.name}`
                  : userProfile?.display_name || "Nostr User"}
              </h3>
              <span
                className={`text-xs px-2.5 py-1 rounded-full border font-semibold tracking-wider ${getTierBadgeClass(
                  user?.subscription_tier,
                )}`}
              >
                {user?.subscription_tier ?? "FREE"}
              </span>
            </div>

            {userProfile?.nip05 && (
              <p className="text-xs text-purple-400 font-mono flex items-center gap-1">
                <Shield className="w-3.5 h-3.5" />
                <span>{userProfile.nip05}</span>
              </p>
            )}

            {userProfile?.about && (
              <p className="text-xs text-gray-300 max-w-2xl mt-1">
                {userProfile.about}
              </p>
            )}
          </div>
        </div>

        {/* Pubkeys Display */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-gray-800/80">
          <div className="bg-gray-900/80 border border-gray-800 rounded-xl p-3.5 space-y-1">
            <span className="text-[11px] font-medium text-gray-400 block uppercase tracking-wider">
              Npub Address (NIP-19)
            </span>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono text-gray-200 truncate">
                {userProfile?.npub || user?.pubkey}
              </span>
              <button
                onClick={() =>
                  copyToClipboard(
                    userProfile?.npub || user?.pubkey || "",
                    "npub",
                  )
                }
                className="p-1.5 text-gray-400 hover:text-white bg-gray-800 hover:bg-gray-700 rounded-lg transition-colors shrink-0"
                title="Copy npub"
              >
                {copiedField === "npub" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="bg-gray-900/80 border border-gray-800 rounded-xl p-3.5 space-y-1">
            <span className="text-[11px] font-medium text-gray-400 block uppercase tracking-wider">
              Hex Public Key
            </span>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono text-gray-200 truncate">
                {user?.pubkey}
              </span>
              <button
                onClick={() => copyToClipboard(user?.pubkey || "", "hex")}
                className="p-1.5 text-gray-400 hover:text-white bg-gray-800 hover:bg-gray-700 rounded-lg transition-colors shrink-0"
                title="Copy Hex Pubkey"
              >
                {copiedField === "hex" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Account Stats & Usage Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-gray-400">
            <span className="text-xs font-medium">Credit Balance</span>
            <Zap className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-amber-400 font-mono">
            {user?.credit_balance ?? 0}{" "}
            <span className="text-xs font-normal text-gray-400">sats</span>
          </p>
        </div>

        <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-gray-400">
            <span className="text-xs font-medium">Webhook Endpoints</span>
            <Layers className="w-4 h-4 text-purple-400" />
          </div>
          <p className="text-2xl font-bold text-white font-mono">
            {user?.total_endpoints_count ?? 0}
          </p>
        </div>

        <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-gray-400">
            <span className="text-xs font-medium">Total Shares Executed</span>
            <Radio className="w-4 h-4 text-indigo-400" />
          </div>
          <p className="text-2xl font-bold text-white font-mono">
            {user?.total_shares_count ?? 0}
          </p>
        </div>

        <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-gray-400">
            <span className="text-xs font-medium">Member Since</span>
            <Calendar className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-sm font-semibold text-gray-200">
            {formattedCreatedDate}
          </p>
        </div>
      </div>

      {/* NIP-51 Discovered Lists Section */}
      <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <ListFilter className="w-4 h-4 text-purple-400" />
            <span>NIP-51 Lists Associated with User</span>
          </h3>
          <span className="text-xs text-gray-400 font-mono">
            {nip51Lists.length} list(s) found
          </span>
        </div>

        {loadingLists ? (
          <div className="p-8 text-center text-xs text-gray-500">
            Fetching NIP-51 lists from Nostr relays...
          </div>
        ) : nip51Lists.length === 0 ? (
          <div className="p-8 text-center bg-gray-900/40 border border-gray-800 rounded-xl space-y-1">
            <p className="text-xs text-gray-400">
              No NIP-51 lists discovered on public relays for this pubkey.
            </p>
            <p className="text-[11px] text-gray-500">
              You can create NIP-51 relay/bookmark/mute lists in any Nostr
              client.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {nip51Lists.map((list) => (
              <div
                key={list.id}
                className="bg-gray-900/80 border border-gray-800 rounded-xl p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-purple-300">
                    {list.title}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/20">
                    Kind {list.kind}
                  </span>
                </div>

                <div className="text-[11px] text-gray-400 font-mono">
                  Items Count: {list.items.length} item(s)
                </div>

                {list.relays.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {list.relays.slice(0, 3).map((r) => (
                      <span
                        key={r}
                        className="text-[10px] bg-gray-950 text-gray-400 px-2 py-0.5 rounded font-mono border border-gray-800"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
