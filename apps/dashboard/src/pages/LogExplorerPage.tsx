import React, { useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import { trackEvent } from "../lib/analytics";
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
  RotateCw,
  Send,
  Server,
  RefreshCw,
  Bug,
  HelpCircle,
  Trash2,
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

interface RelayPublishResult {
  relay: string;
  success: boolean;
  message?: string;
  roundtripMs?: number;
}

interface ExecutionErrorDetail {
  stage:
    | "WEBHOOK_VERIFICATION"
    | "QUOTA_CHECK"
    | "BODY_READ"
    | "CONDITION_EVALUATION"
    | "TEMPLATE_COMPILATION"
    | "EVENT_SIGNING"
    | "RELAY_BROADCAST"
    | "SYSTEM_ERROR";
  error: string;
  code?: string;
  timestamp?: string;
  details?: Record<string, unknown>;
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
  const [isResharing, setIsResharing] = useState<boolean>(false);
  const [reshareMessage, setReshareMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [showRawRelayJson, setShowRawRelayJson] = useState<boolean>(false);
  const [isClearingLogs, setIsClearingLogs] = useState<boolean>(false);
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);

  const getExecutionErrorDetail = (
    details: unknown,
  ): ExecutionErrorDetail | null => {
    if (!details) return null;
    if (typeof details === "object" && details !== null) {
      if ("error_detail" in details && details.error_detail) {
        return details.error_detail as ExecutionErrorDetail;
      }
    }
    if (Array.isArray(details)) {
      for (const item of details) {
        if (item && typeof item === "object") {
          if ("error" in item && typeof item.error === "string") {
            return {
              stage: "SYSTEM_ERROR",
              error: item.error,
            };
          }
          if (
            "message" in item &&
            typeof item.message === "string" &&
            !("relay" in item)
          ) {
            return {
              stage: "CONDITION_EVALUATION",
              error: item.message,
            };
          }
        }
      }
    }
    return null;
  };

  const getRelayDeliveryList = (details: unknown): RelayPublishResult[] => {
    if (!details) return [];
    if (
      typeof details === "object" &&
      details !== null &&
      "relay_results" in details &&
      Array.isArray((details as { relay_results: unknown }).relay_results)
    ) {
      return (
        details as { relay_results: RelayPublishResult[] }
      ).relay_results.filter(
        (item) =>
          item &&
          typeof item === "object" &&
          "relay" in item &&
          typeof item.relay === "string",
      );
    }
    if (Array.isArray(details)) {
      return details.filter(
        (item) =>
          item &&
          typeof item === "object" &&
          "relay" in item &&
          typeof (item as RelayPublishResult).relay === "string",
      ) as RelayPublishResult[];
    }
    return [];
  };

  const getStageGuidance = (stage?: string): string => {
    switch (stage) {
      case "WEBHOOK_VERIFICATION":
        return "Webhook secret verification failed. Verify the secret configured in your rule matches your provider's HTTP request header (X-Webhook-Secret) or URL query parameter (?secret=...).";
      case "QUOTA_CHECK":
        return "User quota or credit balance limit was reached. Check your subscription tier and credit balance.";
      case "BODY_READ":
        return "Failed to read incoming request body. Ensure caller sends valid POST data.";
      case "EVENT_SIGNING":
        return "Check your rule's signing configuration (NIP-46 remote signer connection, private key, or relay connectivity).";
      case "TEMPLATE_COMPILATION":
        return "Check your content template syntax and ensure referenced JSON fields match the incoming payload.";
      case "RELAY_BROADCAST":
        return "Verify that target relays are reachable and accepting events without authentication or rate limits.";
      case "CONDITION_EVALUATION":
        return "The incoming payload did not satisfy the rule's filter condition or condition evaluation failed.";
      default:
        return "Review the raw execution payload and relay log output for additional context.";
    }
  };

  const handleReshare = async (
    logId: string,
    scope: "failed" | "all" = "failed",
    customRelays?: string[],
  ): Promise<void> => {
    setIsResharing(true);
    setReshareMessage(null);
    try {
      const res = await apiRequest<{
        success: boolean;
        message: string;
        status: "SUCCESS" | "FAILED";
        delivery_details: unknown;
        error?: string;
      }>(`/api/v1/logs/${logId}/retry`, {
        method: "POST",
        body: JSON.stringify({
          scope,
          ...(customRelays ? { relays: customRelays } : {}),
        }),
      });

      if (res.success) {
        trackEvent("log_reshared", { logId, scope });
        setReshareMessage({
          type: "success",
          text: res.message || "Event successfully reshared to target relays!",
        });

        setSelectedLog((prev) =>
          prev && prev.id === logId
            ? {
                ...prev,
                status: res.status,
                delivery_details: res.delivery_details,
              }
            : prev,
        );

        setLogs((prevLogs) =>
          prevLogs.map((item) =>
            item.id === logId
              ? {
                  ...item,
                  status: res.status,
                  delivery_details: res.delivery_details,
                }
              : item,
          ),
        );
      } else {
        setReshareMessage({
          type: "error",
          text: res.error || "Failed to reshare event to relays.",
        });
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setReshareMessage({
        type: "error",
        text: errMsg || "Failed to reshare event.",
      });
    } finally {
      setIsResharing(false);
    }
  };

  const openLogDetail = (log: WebhookLogItem): void => {
    setSelectedLog(log);
    setReshareMessage(null);
    setShowRawRelayJson(false);
  };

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

  const handleClearLogs = async (): Promise<void> => {
    setIsClearingLogs(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        message: string;
        deleted_count: number;
      }>("/api/v1/logs", {
        method: "DELETE",
      });
      if (res.success) {
        setLogs([]);
        setPagination((prev) => ({ ...prev, total: 0, totalPages: 1 }));
      }
    } catch (_err) {
      // quiet fail
    } finally {
      setIsClearingLogs(false);
      setShowClearConfirm(false);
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
          <button
            onClick={() => setShowClearConfirm(true)}
            className="px-3.5 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded-xl text-xs font-medium transition-colors flex items-center gap-2"
          >
            <Trash2 className="w-4 h-4" /> Clear All Logs
          </button>
        </div>
      </div>

      {/* Clear Confirmation Modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#111827] border border-gray-800 rounded-2xl p-6 max-w-sm w-full mx-4 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <h3 className="text-lg font-bold text-white mb-2">
              Clear Execution Logs
            </h3>
            <p className="text-sm text-gray-400 mb-6">
              Are you sure you want to permanently delete all your execution
              logs? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-lg text-xs font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleClearLogs}
                disabled={isClearingLogs}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-2"
              >
                {isClearingLogs ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                Delete All
              </button>
            </div>
          </div>
        </div>
      )}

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
                    onClick={() => openLogDetail(log)}
                    className="hover:bg-gray-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-4 px-6 text-gray-300 font-mono">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-4 px-6 font-semibold text-white">
                      <div>{log.rule_name || "Webhook Rule"}</div>
                      {log.status === "FAILED" &&
                        getExecutionErrorDetail(log.delivery_details) && (
                          <div className="text-[11px] font-normal text-rose-400 font-mono mt-0.5 truncate max-w-xs">
                            {
                              getExecutionErrorDetail(log.delivery_details)
                                ?.error
                            }
                          </div>
                        )}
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
                          openLogDetail(log);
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
            <div className="flex-1 p-6 overflow-y-auto space-y-4">
              {((): React.ReactNode => {
                const errDetail = getExecutionErrorDetail(
                  selectedLog.delivery_details,
                );
                if (
                  !errDetail &&
                  selectedLog.status !== "FAILED" &&
                  selectedLog.status !== "SKIPPED"
                ) {
                  return null;
                }
                const isSkipped = selectedLog.status === "SKIPPED";
                return (
                  <div
                    className={`p-4 rounded-xl border text-xs space-y-2.5 ${
                      isSkipped
                        ? "bg-amber-500/10 border-amber-500/30 text-amber-200"
                        : "bg-rose-500/10 border-rose-500/30 text-rose-200"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-semibold text-sm">
                        <Bug
                          className={`w-4 h-4 ${isSkipped ? "text-amber-400" : "text-rose-400"}`}
                        />
                        <span>Execution Debug & Failure Detail</span>
                      </div>
                      {errDetail?.stage && (
                        <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-black/40 border border-white/10 tracking-wider">
                          Stage: {errDetail.stage}
                        </span>
                      )}
                    </div>

                    <div className="bg-black/60 p-3 rounded-lg border border-white/10 font-mono text-[11px] text-gray-200 break-words leading-relaxed">
                      {errDetail?.error ||
                        (isSkipped
                          ? "Condition filter evaluated to false"
                          : "Task execution failed")}
                    </div>

                    <div className="text-[11px] text-gray-400 flex items-start gap-1.5 pt-0.5">
                      <HelpCircle className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
                      <span>{getStageGuidance(errDetail?.stage)}</span>
                    </div>
                  </div>
                );
              })()}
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
                <div className="space-y-4">
                  {/* Reshare Action Control Bar */}
                  <div className="bg-gray-900/90 p-4 rounded-xl border border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-semibold text-gray-200 flex items-center gap-2">
                        <RotateCw className="w-4 h-4 text-purple-400" /> Event
                        Reshare / Rebroadcast
                      </h4>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        Reshare this signed Nostr event directly to relays.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleReshare(selectedLog.id, "failed")}
                        disabled={isResharing || !selectedLog.generated_event}
                        className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 shadow-lg shadow-purple-500/20"
                      >
                        {isResharing ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        Reshare Failed Relays
                      </button>

                      <button
                        onClick={() => handleReshare(selectedLog.id, "all")}
                        disabled={isResharing || !selectedLog.generated_event}
                        className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 disabled:opacity-50 text-gray-200 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                      >
                        Reshare All
                      </button>
                    </div>
                  </div>

                  {/* Reshare Alert Message */}
                  {reshareMessage && (
                    <div
                      className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                        reshareMessage.type === "success"
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                          : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {reshareMessage.type === "success" ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                        )}
                        <span>{reshareMessage.text}</span>
                      </div>
                      <button
                        onClick={() => setReshareMessage(null)}
                        className="p-1 hover:bg-white/10 rounded transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* View Mode Toggle */}
                  <div className="flex items-center justify-between text-xs text-gray-400 px-1">
                    <span>Relay Delivery Breakdown</span>
                    <button
                      onClick={() => setShowRawRelayJson(!showRawRelayJson)}
                      className="hover:text-gray-200 underline font-mono text-[11px]"
                    >
                      {showRawRelayJson
                        ? "Show Structured View"
                        : "Show Raw JSON"}
                    </button>
                  </div>

                  {showRawRelayJson ? (
                    <div className="bg-gray-950 p-4 rounded-xl border border-gray-800 font-mono text-xs text-gray-300 overflow-x-auto">
                      <pre>
                        {JSON.stringify(selectedLog.delivery_details, null, 2)}
                      </pre>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {getRelayDeliveryList(selectedLog.delivery_details)
                        .length === 0 ? (
                        <div className="bg-gray-950/60 p-6 rounded-xl border border-gray-800 text-center text-xs text-gray-500">
                          No per-relay delivery responses recorded.
                        </div>
                      ) : (
                        getRelayDeliveryList(selectedLog.delivery_details).map(
                          (relayRes, idx) => (
                            <div
                              key={relayRes.relay || idx}
                              className="bg-gray-950 p-3.5 rounded-xl border border-gray-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-gray-700/80 transition-colors"
                            >
                              <div className="flex items-center gap-3 overflow-hidden">
                                <Server className="w-4 h-4 text-gray-400 shrink-0" />
                                <div className="min-w-0">
                                  <div className="font-mono text-xs font-semibold text-gray-200 truncate">
                                    {relayRes.relay}
                                  </div>
                                  {relayRes.message && (
                                    <div className="text-[11px] text-gray-400 mt-0.5 truncate">
                                      {relayRes.message}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
                                {typeof relayRes.roundtripMs === "number" && (
                                  <span className="text-[11px] font-mono text-gray-400 bg-gray-900 px-2 py-0.5 rounded border border-gray-800">
                                    {relayRes.roundtripMs}ms
                                  </span>
                                )}

                                {relayRes.success ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-400 text-xs bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20 font-medium">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> OK
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-rose-400 text-xs bg-rose-500/10 px-2.5 py-0.5 rounded-full border border-rose-500/20 font-medium">
                                    <XCircle className="w-3.5 h-3.5" /> Failed
                                  </span>
                                )}

                                {!relayRes.success &&
                                  Boolean(selectedLog.generated_event) && (
                                    <button
                                      onClick={() =>
                                        handleReshare(
                                          selectedLog.id,
                                          "failed",
                                          [relayRes.relay],
                                        )
                                      }
                                      disabled={isResharing}
                                      className="px-2.5 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 rounded-lg text-xs font-medium transition-colors"
                                    >
                                      Retry
                                    </button>
                                  )}
                              </div>
                            </div>
                          ),
                        )
                      )}
                    </div>
                  )}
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
