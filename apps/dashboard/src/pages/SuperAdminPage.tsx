import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../lib/api";
import {
  Users,
  CreditCard,
  Activity,
  CheckCircle2,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

interface AdminStats {
  total_users: number;
  paid_users: number;
  active_users: number;
}

interface UserRecord {
  pubkey: string;
  credit_balance: number;
  subscription_tier: string;
  created_at: string;
  subscription_expires_at: string | null;
}

export const SuperAdminPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const superAdminEnv = import.meta.env.VITE_SUPER_ADMIN_PUBKEYS || "";
  const superAdmins = superAdminEnv
    .split(",")
    .map((k: string) => k.trim().toLowerCase())
    .filter(Boolean);
  const isSuperAdmin = user && superAdmins.includes(user.pubkey.toLowerCase());

  useEffect(() => {
    if (!isSuperAdmin) return;

    const fetchAdminData = async () => {
      try {
        setLoading(true);
        const [statsRes, usersRes] = await Promise.all([
          apiRequest<{ success: boolean; stats: AdminStats }>(
            "/api/v1/admin/stats",
          ),
          apiRequest<{ success: boolean; users: UserRecord[] }>(
            "/api/v1/admin/users",
          ),
        ]);

        if (statsRes.success) setStats(statsRes.stats);
        if (usersRes.success) setUsers(usersRes.users);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load admin data",
        );
      } finally {
        setLoading(false);
      }
    };

    fetchAdminData();
  }, [isSuperAdmin]);

  if (!isSuperAdmin) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-gray-500">
        <ShieldAlert className="w-12 h-12 mb-4 text-rose-500/50" />
        <p>You do not have permission to view this page.</p>
      </div>
    );
  }

  if (loading) {
    return <div className="text-gray-400">Loading admin dashboard...</div>;
  }

  if (error) {
    return <div className="text-rose-400">Error: {error}</div>;
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h2 className="text-xl font-bold text-white tracking-tight">
          Super Admin Dashboard
        </h2>
        <p className="text-sm text-gray-400">
          Platform overview and user management.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-[#111827]/70 p-6 rounded-2xl border border-gray-800 shadow-xl flex items-center gap-4">
          <div className="w-12 h-12 bg-purple-500/10 rounded-xl flex items-center justify-center border border-purple-500/20">
            <Users className="w-6 h-6 text-purple-400" />
          </div>
          <div>
            <div className="text-gray-400 text-sm font-medium">Total Users</div>
            <div className="text-2xl font-bold text-white font-mono">
              {stats?.total_users || 0}
            </div>
          </div>
        </div>

        <div className="bg-[#111827]/70 p-6 rounded-2xl border border-gray-800 shadow-xl flex items-center gap-4">
          <div className="w-12 h-12 bg-emerald-500/10 rounded-xl flex items-center justify-center border border-emerald-500/20">
            <CreditCard className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <div className="text-gray-400 text-sm font-medium">
              Paid Subscriptions
            </div>
            <div className="text-2xl font-bold text-white font-mono">
              {stats?.paid_users || 0}
            </div>
          </div>
        </div>

        <div className="bg-[#111827]/70 p-6 rounded-2xl border border-gray-800 shadow-xl flex items-center gap-4">
          <div className="w-12 h-12 bg-blue-500/10 rounded-xl flex items-center justify-center border border-blue-500/20">
            <Activity className="w-6 h-6 text-blue-400" />
          </div>
          <div>
            <div className="text-gray-400 text-sm font-medium">
              Active Users (With Rules)
            </div>
            <div className="text-2xl font-bold text-white font-mono">
              {stats?.active_users || 0}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl overflow-hidden shadow-xl mt-8">
        <div className="p-4 border-b border-gray-800/80 bg-gray-900/40">
          <h3 className="text-sm font-bold text-gray-200">Recent Users</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-gray-900/80 border-b border-gray-800 text-gray-400 font-semibold uppercase tracking-wider">
                <th className="py-3.5 px-6">Pubkey</th>
                <th className="py-3.5 px-6">Tier</th>
                <th className="py-3.5 px-6">Credits</th>
                <th className="py-3.5 px-6">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60">
              {users.map((u) => (
                <tr
                  key={u.pubkey}
                  onClick={() => navigate(`/dashboard/admin/users/${u.pubkey}`)}
                  className="hover:bg-gray-800/40 transition-colors cursor-pointer"
                >
                  <td className="py-4 px-6 text-gray-300 font-mono text-[11px] group-hover:text-purple-400">
                    {u.pubkey.substring(0, 12)}...{u.pubkey.substring(52)}
                  </td>
                  <td className="py-4 px-6">
                    {u.subscription_tier !== "FREE" ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400 text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 font-bold uppercase tracking-wider">
                        <CheckCircle2 className="w-3 h-3" />{" "}
                        {u.subscription_tier}
                      </span>
                    ) : (
                      <span className="text-gray-500 font-mono text-[10px] uppercase font-bold tracking-wider">
                        Free
                      </span>
                    )}
                  </td>
                  <td className="py-4 px-6 font-mono text-amber-400">
                    {u.credit_balance} sats
                  </td>
                  <td className="py-4 px-6 text-gray-400">
                    {new Date(u.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-gray-500">
                    No users found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
