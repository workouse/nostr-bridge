import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  User as UserIcon,
  Calendar,
  CreditCard,
  Activity,
  CheckCircle2,
  ShieldAlert,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { fetchNostrProfile, NostrUserProfile } from "@nostrbridge/nostr";
import { useAuth } from "../context/AuthContext";

interface UserDetails {
  pubkey: string;
  credit_balance: number;
  subscription_tier: string;
  created_at: string;
  subscription_expires_at: string | null;
}

export const AdminUserProfilePage: React.FC = () => {
  const { pubkey } = useParams<{ pubkey: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [userDetails, setUserDetails] = useState<UserDetails | null>(null);
  const [ruleCount, setRuleCount] = useState<number>(0);
  const [nostrProfile, setNostrProfile] = useState<NostrUserProfile | null>(
    null,
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const superAdminEnv = import.meta.env.VITE_SUPER_ADMIN_PUBKEYS || "";
  const superAdmins = superAdminEnv
    .split(",")
    .map((k: string) => k.trim().toLowerCase())
    .filter(Boolean);
  const isSuperAdmin = user && superAdmins.includes(user.pubkey.toLowerCase());

  useEffect(() => {
    if (!isSuperAdmin || !pubkey) return;

    const fetchProfileData = async () => {
      try {
        setLoading(true);
        // Fetch from backend
        const res = await apiRequest<{
          success: boolean;
          user: UserDetails;
          ruleCount: number;
        }>(`/api/v1/admin/users/${pubkey}`);
        if (!res.success || !res.user) {
          throw new Error("Failed to load user details");
        }
        setUserDetails(res.user);
        setRuleCount(res.ruleCount);

        // Fetch Nostr Profile
        const profile = await fetchNostrProfile(pubkey);
        setNostrProfile(profile);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load profile data",
        );
      } finally {
        setLoading(false);
      }
    };

    fetchProfileData();
  }, [isSuperAdmin, pubkey]);

  if (!isSuperAdmin) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-gray-500">
        <ShieldAlert className="w-12 h-12 mb-4 text-rose-500/50" />
        <p>You do not have permission to view this page.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <button
        onClick={() => navigate("/dashboard/admin")}
        className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Super Admin
      </button>

      {loading ? (
        <div className="text-gray-400">Loading user profile...</div>
      ) : error ? (
        <div className="text-rose-400 bg-rose-500/10 border border-rose-500/20 p-4 rounded-xl">
          Error: {error}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header Profile Card */}
          <div className="bg-[#111827]/70 p-8 rounded-2xl border border-gray-800 shadow-xl relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-32 bg-gradient-to-r from-purple-500/20 via-blue-500/20 to-emerald-500/20 blur-xl opacity-50 pointer-events-none"></div>

            <div className="relative flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
              <div className="w-24 h-24 rounded-full overflow-hidden border-4 border-gray-800 bg-gray-900 flex-shrink-0">
                {nostrProfile?.picture ? (
                  <img
                    src={nostrProfile.picture}
                    alt="Profile"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-500">
                    <UserIcon className="w-10 h-10" />
                  </div>
                )}
              </div>

              <div className="flex-1">
                <h1 className="text-2xl font-bold text-white tracking-tight">
                  {nostrProfile?.display_name ||
                    nostrProfile?.name ||
                    "Unknown User"}
                </h1>
                {nostrProfile?.nip05 && (
                  <p className="text-sm text-purple-400 font-medium mt-1">
                    {nostrProfile.nip05}
                  </p>
                )}
                <div className="mt-3 inline-flex items-center gap-2 bg-gray-900/80 px-3 py-1.5 rounded-lg border border-gray-800/80 max-w-full overflow-hidden">
                  <span className="text-xs text-gray-500 font-medium">
                    PUBKEY
                  </span>
                  <span className="text-xs text-gray-300 font-mono truncate select-all">
                    {pubkey}
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-center sm:items-end justify-center">
                {userDetails?.subscription_tier !== "FREE" ? (
                  <div className="inline-flex items-center gap-2 text-emerald-400 bg-emerald-500/10 px-4 py-2 rounded-xl border border-emerald-500/20 font-bold uppercase tracking-wider shadow-[0_0_15px_rgba(16,185,129,0.15)]">
                    <CheckCircle2 className="w-5 h-5" />{" "}
                    {userDetails?.subscription_tier}
                  </div>
                ) : (
                  <div className="text-gray-400 font-mono text-sm uppercase font-bold tracking-wider bg-gray-800/50 px-4 py-2 rounded-xl border border-gray-700">
                    Free Tier
                  </div>
                )}
              </div>
            </div>

            {nostrProfile?.about && (
              <div className="mt-6 pt-6 border-t border-gray-800/60 relative">
                <p className="text-sm text-gray-300 leading-relaxed max-w-3xl whitespace-pre-wrap">
                  {nostrProfile.about}
                </p>
              </div>
            )}
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-[#111827]/70 p-6 rounded-2xl border border-gray-800 shadow-xl flex items-center gap-4 hover:border-gray-700 transition-colors">
              <div className="w-12 h-12 bg-amber-500/10 rounded-xl flex items-center justify-center border border-amber-500/20">
                <CreditCard className="w-6 h-6 text-amber-400" />
              </div>
              <div>
                <div className="text-gray-400 text-sm font-medium">
                  Credit Balance
                </div>
                <div className="text-2xl font-bold text-white font-mono">
                  {userDetails?.credit_balance.toLocaleString()}{" "}
                  <span className="text-sm text-gray-500 font-sans">sats</span>
                </div>
              </div>
            </div>

            <div className="bg-[#111827]/70 p-6 rounded-2xl border border-gray-800 shadow-xl flex items-center gap-4 hover:border-gray-700 transition-colors">
              <div className="w-12 h-12 bg-blue-500/10 rounded-xl flex items-center justify-center border border-blue-500/20">
                <Activity className="w-6 h-6 text-blue-400" />
              </div>
              <div>
                <div className="text-gray-400 text-sm font-medium">
                  Rules Created
                </div>
                <div className="text-2xl font-bold text-white font-mono">
                  {ruleCount}
                </div>
              </div>
            </div>

            <div className="bg-[#111827]/70 p-6 rounded-2xl border border-gray-800 shadow-xl flex items-center gap-4 hover:border-gray-700 transition-colors">
              <div className="w-12 h-12 bg-purple-500/10 rounded-xl flex items-center justify-center border border-purple-500/20">
                <Calendar className="w-6 h-6 text-purple-400" />
              </div>
              <div>
                <div className="text-gray-400 text-sm font-medium">
                  Joined Platform
                </div>
                <div className="text-lg font-bold text-white">
                  {userDetails?.created_at
                    ? new Date(userDetails.created_at).toLocaleDateString(
                        undefined,
                        {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        },
                      )
                    : "Unknown"}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
