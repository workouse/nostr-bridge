import React, { useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  X,
  Layers,
  Code,
  Radio,
} from "lucide-react";

interface WebhookLogItem {
  id: string;
  rule_id: string;
  rule_name: string;
  status: "SUCCESS" | "FAILED" | "SKIPPED";
  incoming_payload: unknown;
  generated_event: unknown;
  delivery_details: unknown;
  credits_deducted: number;
  created_at: string;
}

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export const LogExplorerPage: React.FC = () => {
  const [logs, setLogs] = useState<WebhookLogItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  });
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedLog, setSelectedLog] = useState<WebhookLogItem | null>(null);
  const [activeTab, setActiveTab] = useState<"payload" | "event" | "relays">(
    "payload",
  );

  const fetchLogs = async (page = 1, status = statusFilter): Promise<void> => {
    setLoading(true);
    try {
      let query = `/api/v1/logs?page=${page}&limit=${pagination.limit}`;
      if (status) query += `&status=${status}`;

      const res = await apiRequest<{
        success: boolean;
        logs: WebhookLogItem[];
        pagination: PaginationMeta;
      }>(query);

      if (res.success) {
        setLogs(res.logs || []);
        setPagination(res.pagination);
      }
    } catch (_err) {
      // quiet fail
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs(1, statusFilter);
  }, [statusFilter]);

  const handlePageChange = (newPage: number): void => {
    if (newPage >= 1 && newPage <= pagination.totalPages) {
      fetchLogs(newPage);
    }
  };

  const getStatusBadge = (status: string): JSX.Element => {
    switch (status) {
      case "SUCCESS":
        return (
          <span className="inline-flex items-center gap-1 text-emerald-400 text-xs bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" /> Success
          </span>
        );
      case "FAILED":
        return (
          <span className="inline-flex items-center gap-1 text-rose-400 text-xs bg-rose-500/10 px-2.5 py-1 rounded-full border border-rose-500/20 font-medium">
            <XCircle className="w-3.5 h-3.5" /> Failed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-amber-400 text-xs bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20 font-medium">
            <AlertTriangle className="w-3.5 h-3.5" /> Skipped
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto relative">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            Execution Logs
          </h2>
          <p className="text-sm text-gray-400">
            Audit raw webhook payloads, translated Nostr events, and per-relay
            WebSocket response logs.
          </p>
        </div>

        {/* Filter dropdown */}
        <div className="flex items-center gap-3 self-start sm:self-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2 bg-gray-900 border border-gray-800 focus:border-purple-500 rounded-xl text-xs text-gray-200 outline-none transition-colors"
          >
            <option value="">All Statuses</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILED">Failed</option>
            <option value="SKIPPED">Skipped</option>
          </select>
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl overflow-hidden shadow-xl">
        {loading ? (
          <div className="p-12 text-center text-sm text-gray-500">
            Loading log history...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-500">
            No execution logs match the selected criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-gray-900/80 border-b border-gray-800 text-gray-400 font-semibold uppercase tracking-wider">
                  <th className="py-3.5 px-6">Timestamp</th>
                  <th className="py-3.5 px-6">Rule Name</th>
                  <th className="py-3.5 px-6">Status</th>
                  <th className="py-3.5 px-6">Credits</th>
                  <th className="py-3.5 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/60">
                {logs.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => setSelectedLog(log)}
                    className="hover:bg-gray-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-4 px-6 text-gray-300 font-mono">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-4 px-6 font-semibold text-white">
                      {log.rule_name || "Webhook Rule"}
                    </td>
                    <td className="py-4 px-6">{getStatusBadge(log.status)}</td>
                    <td className="py-4 px-6 font-mono text-amber-400">
                      {log.credits_deducted > 0
                        ? `-${log.credits_deducted} sats`
                        : "0 sats"}
                    </td>
                    <td className="py-4 px-6 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedLog(log);
                        }}
                        className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-lg text-xs font-medium transition-colors"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        <div className="p-4 border-t border-gray-800/80 flex items-center justify-between text-xs text-gray-400">
          <div>
            Showing Page{" "}
            <span className="text-white font-semibold">{pagination.page}</span>{" "}
            of{" "}
            <span className="text-white font-semibold">
              {pagination.totalPages}
            </span>{" "}
            ({pagination.total} total logs)
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => handlePageChange(pagination.page - 1)}
              disabled={pagination.page <= 1}
              className="p-1.5 bg-gray-800 disabled:opacity-40 hover:bg-gray-700 text-gray-200 rounded-lg transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => handlePageChange(pagination.page + 1)}
              disabled={pagination.page >= pagination.totalPages}
              className="p-1.5 bg-gray-800 disabled:opacity-40 hover:bg-gray-700 text-gray-200 rounded-lg transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Slide-over Inspection Panel */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-2xl bg-[#0F172A] border-l border-gray-800 h-full flex flex-col justify-between shadow-2xl animate-in slide-in-from-right duration-200">
            {/* Header */}
            <div className="p-6 border-b border-gray-800 flex items-center justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-3">
                  <h3 className="text-base font-bold text-white">
                    Execution Log Detail
                  </h3>
                  {getStatusBadge(selectedLog.status)}
                </div>
                <p className="text-xs text-gray-400 font-mono">
                  {selectedLog.id}
                </p>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-gray-800 px-6 bg-gray-900/40">
              <button
                onClick={() => setActiveTab("payload")}
                className={`py-3 px-4 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors ${
                  activeTab === "payload"
                    ? "border-purple-500 text-purple-300"
                    : "border-transparent text-gray-400 hover:text-gray-200"
                }`}
              >
                <Code className="w-3.5 h-3.5" /> Incoming Payload
              </button>
              <button
                onClick={() => setActiveTab("event")}
                className={`py-3 px-4 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors ${
                  activeTab === "event"
                    ? "border-purple-500 text-purple-300"
                    : "border-transparent text-gray-400 hover:text-gray-200"
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> Signed Event
              </button>
              <button
                onClick={() => setActiveTab("relays")}
                className={`py-3 px-4 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors ${
                  activeTab === "relays"
                    ? "border-purple-500 text-purple-300"
                    : "border-transparent text-gray-400 hover:text-gray-200"
                }`}
              >
                <Radio className="w-3.5 h-3.5" /> Relay Delivery Status
              </button>
            </div>

            {/* Content View */}
            <div className="flex-1 p-6 overflow-y-auto">
              {activeTab === "payload" && (
                <div className="bg-gray-950 p-4 rounded-xl border border-gray-800 font-mono text-xs text-gray-300 overflow-x-auto">
                  <pre>
                    {JSON.stringify(selectedLog.incoming_payload, null, 2)}
                  </pre>
                </div>
              )}

              {activeTab === "event" && (
                <div className="bg-gray-950 p-4 rounded-xl border border-gray-800 font-mono text-xs text-purple-300 overflow-x-auto">
                  <pre>
                    {selectedLog.generated_event
                      ? JSON.stringify(selectedLog.generated_event, null, 2)
                      : "No Nostr event was generated for this log."}
                  </pre>
                </div>
              )}

              {activeTab === "relays" && (
                <div className="bg-gray-950 p-4 rounded-xl border border-gray-800 font-mono text-xs text-gray-300 overflow-x-auto">
                  <pre>
                    {JSON.stringify(selectedLog.delivery_details, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-gray-800 text-xs text-gray-500 flex justify-between">
              <span>
                Timestamp: {new Date(selectedLog.created_at).toISOString()}
              </span>
              <span>Deducted: {selectedLog.credits_deducted} sats</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
