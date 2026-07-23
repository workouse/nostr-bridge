import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/api";
import {
  Webhook,
  FileText,
  Zap,
  Shield,
  Plus,
  ArrowUpRight,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from "lucide-react";

interface RecentLog {
  id: string;
  rule_name: string;
  status: "SUCCESS" | "FAILED" | "SKIPPED";
  created_at: string;
}

export const DashboardOverview: React.FC = () => {
  const { user } = useAuth();
  const [recentLogs, setRecentLogs] = useState<RecentLog[]>([]);
  const [activeRulesCount, setActiveRulesCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    async function fetchData(): Promise<void> {
      try {
        const [rulesRes, logsRes] = await Promise.all([
          apiRequest<{ success: boolean; rules: unknown[] }>("/api/v1/rules"),
          apiRequest<{ success: boolean; logs: RecentLog[] }>(
            "/api/v1/logs?limit=5",
          ),
        ]);
        if (rulesRes.success) {
          setActiveRulesCount(rulesRes.rules.length);
        }
        if (logsRes.success) {
          setRecentLogs(logsRes.logs || []);
        }
      } catch (_e) {
        // quiet error handling for overview
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const getStatusBadge = (status: string): JSX.Element => {
    switch (status) {
      case "SUCCESS":
        return (
          <span className="inline-flex items-center gap-1 text-emerald-400 text-xs bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
            <CheckCircle2 className="w-3 h-3" /> Success
          </span>
        );
      case "FAILED":
        return (
          <span className="inline-flex items-center gap-1 text-rose-400 text-xs bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20">
            <XCircle className="w-3 h-3" /> Failed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-amber-400 text-xs bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
            <AlertTriangle className="w-3 h-3" /> Skipped
          </span>
        );
    }
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-purple-900/30 via-indigo-900/20 to-gray-900/40 p-6 rounded-2xl border border-purple-500/20">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            Welcome back! 👋
          </h2>
          <p className="text-sm text-gray-400 mt-1">
            Your NostrBridge engine is ready. Relay webhooks directly into
            signed Nostr events.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/dashboard/rules/new"
            className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium rounded-xl shadow-lg shadow-purple-600/20 flex items-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New Webhook Rule</span>
          </Link>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Metric 1 */}
        <div className="bg-[#111827]/60 border border-gray-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">
              Total Notes Shared
            </span>
            <div className="p-2 bg-purple-500/10 rounded-lg text-purple-400">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-white font-mono">
            {user?.total_shares_count ?? 0}
          </p>
          <p className="text-[11px] text-gray-500">
            Events published across relays
          </p>
        </div>

        {/* Metric 2 */}
        <div className="bg-[#111827]/60 border border-gray-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">
              Active Webhooks
            </span>
            <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-400">
              <Webhook className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-white font-mono">
            {activeRulesCount}
          </p>
          <p className="text-[11px] text-gray-500">
            Configured webhook endpoints
          </p>
        </div>

        {/* Metric 3 */}
        <div className="bg-[#111827]/60 border border-gray-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">
              Credit Balance
            </span>
            <div className="p-2 bg-amber-500/10 rounded-lg text-amber-400">
              <Zap className="w-4 h-4 fill-amber-400/20" />
            </div>
          </div>
          <p className="text-2xl font-bold text-amber-400 font-mono">
            {user?.credit_balance ?? 0}{" "}
            <span className="text-xs font-sans text-gray-400">sats</span>
          </p>
          <p className="text-[11px] text-gray-500">Prepaid Lightning wallet</p>
        </div>

        {/* Metric 4 */}
        <div className="bg-[#111827]/60 border border-gray-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">
              Account Tier
            </span>
            <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-400">
              <Shield className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-white tracking-wide">
            {user?.subscription_tier ?? "FREE"}
          </p>
          <p className="text-[11px] text-gray-500">
            Active subscription package
          </p>
        </div>
      </div>

      {/* Main Overview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Recent Execution Activity (2 Cols) */}
        <div className="lg:col-span-2 bg-[#111827]/60 border border-gray-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-purple-400" />
              <h3 className="text-base font-semibold text-white">
                Recent Executions
              </h3>
            </div>
            <Link
              to="/dashboard/logs"
              className="text-xs text-purple-400 hover:text-purple-300 flex items-center gap-1 font-medium"
            >
              View all <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-gray-500">
              Loading activity logs...
            </div>
          ) : recentLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-500 bg-gray-900/30 rounded-xl border border-gray-800/50">
              No webhook triggers logged yet. Trigger your webhook endpoint to
              see real-time activity here.
            </div>
          ) : (
            <div className="divide-y divide-gray-800/60">
              {recentLogs.map((log) => (
                <div
                  key={log.id}
                  className="py-3 flex items-center justify-between text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold text-gray-200">
                      {log.rule_name || "Webhook Rule"}
                    </p>
                    <p className="text-[11px] text-gray-500 font-mono">
                      {new Date(log.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div>{getStatusBadge(log.status)}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Links & Tips (1 Col) */}
        <div className="space-y-4">
          <div className="bg-[#111827]/60 border border-gray-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-white">
              Quick Actions
            </h3>
            <div className="space-y-2">
              <Link
                to="/dashboard/rules/new"
                className="w-full py-2.5 px-4 bg-gray-900 hover:bg-gray-800 text-gray-200 text-xs font-medium rounded-xl border border-gray-800 flex items-center justify-between transition-colors"
              >
                <span>Create Rule</span>
                <Plus className="w-4 h-4 text-gray-400" />
              </Link>
              <Link
                to="/dashboard/billing"
                className="w-full py-2.5 px-4 bg-gray-900 hover:bg-gray-800 text-gray-200 text-xs font-medium rounded-xl border border-gray-800 flex items-center justify-between transition-colors"
              >
                <span>Top Up Sats</span>
                <Zap className="w-4 h-4 text-amber-400" />
              </Link>
              <Link
                to="/dashboard/logs"
                className="w-full py-2.5 px-4 bg-gray-900 hover:bg-gray-800 text-gray-200 text-xs font-medium rounded-xl border border-gray-800 flex items-center justify-between transition-colors"
              >
                <span>Inspect Logs</span>
                <FileText className="w-4 h-4 text-purple-400" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
