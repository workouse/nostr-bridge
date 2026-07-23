import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { LogOut, RefreshCw, Zap, User as UserIcon } from "lucide-react";

export const Navbar: React.FC = () => {
  const { user, userProfile, logout, refreshUser, isLoading } = useAuth();

  const getDisplayName = (): string => {
    if (userProfile?.name) return `@${userProfile.name}`;
    if (userProfile?.display_name) return userProfile.display_name;
    if (userProfile?.nip05) return userProfile.nip05;
    if (!user?.pubkey) return "Anonymous";
    return `${user.pubkey.slice(0, 8)}...${user.pubkey.slice(-6)}`;
  };

  const getTierBadge = (tier?: string): string => {
    switch (tier) {
      case "PREMIUM":
        return "bg-purple-500/20 text-purple-300 border-purple-500/40";
      case "PAY_GO":
        return "bg-amber-500/20 text-amber-300 border-amber-500/40";
      default:
        return "bg-gray-800 text-gray-300 border-gray-700";
    }
  };

  return (
    <header className="h-16 bg-[#0F172A]/40 backdrop-blur-md border-b border-gray-800/60 px-6 flex items-center justify-between sticky top-0 z-20">
      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold text-gray-200">Dashboard</span>
      </div>

      <div className="flex items-center gap-4">
        {/* Refresh User Data Button */}
        <button
          onClick={() => refreshUser()}
          disabled={isLoading}
          title="Refresh profile and credits"
          className="p-2 text-gray-400 hover:text-gray-200 hover:bg-gray-800/60 rounded-lg transition-colors"
        >
          <RefreshCw
            className={`w-4 h-4 ${isLoading ? "animate-spin text-purple-400" : ""}`}
          />
        </button>

        {/* Credit Balance Badge */}
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-900/80 border border-gray-800 text-xs font-mono text-amber-400">
          <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400/20" />
          <span>{user?.credit_balance ?? 0} sats</span>
        </div>

        {/* Tier Badge */}
        <span
          className={`text-xs px-2.5 py-1 rounded-full border font-semibold tracking-wider ${getTierBadge(
            user?.subscription_tier,
          )}`}
        >
          {user?.subscription_tier ?? "FREE"}
        </span>

        {/* User Identity & Profile Link */}
        <div className="flex items-center gap-3 pl-3 border-l border-gray-800">
          <Link
            to="/dashboard/profile"
            className="flex items-center gap-2.5 text-xs text-gray-200 bg-gray-900/60 hover:bg-gray-800/80 px-3 py-1.5 rounded-xl border border-gray-800 transition-colors"
            title="View Profile"
          >
            {userProfile?.picture ? (
              <img
                src={userProfile.picture}
                alt="Avatar"
                className="w-5 h-5 rounded-full object-cover border border-purple-500/40"
              />
            ) : (
              <UserIcon className="w-4 h-4 text-purple-400" />
            )}
            <span className="font-medium text-gray-200 truncate max-w-[140px]">
              {getDisplayName()}
            </span>
          </Link>

          <button
            onClick={logout}
            title="Sign out"
            className="p-2 text-gray-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
