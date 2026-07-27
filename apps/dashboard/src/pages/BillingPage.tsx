import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/api";
import { trackEvent } from "../lib/analytics";
import { QRCodeSVG } from "qrcode.react";
import {
  Zap,
  Shield,
  Check,
  Copy,
  RefreshCw,
  X,
  QrCode,
  History,
  ArrowDownLeft,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Layers,
  Send,
  Gift,
  Tag,
} from "lucide-react";

interface BillingTransactionItem {
  id: string;
  user_pubkey: string;
  type:
    | "TOPUP"
    | "PREMIUM_PURCHASE"
    | "ENDPOINT_CREATION"
    | "WEBHOOK_SHARE"
    | "PROMO_CLAIM";
  amount_sats: number;
  description: string;
  reference_id?: string | null;
  created_at: string;
}

interface HistoryPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export const BillingPage: React.FC = () => {
  const { user, refreshUser } = useAuth();

  const [topUpAmountSats, setTopUpAmountSats] = useState<number>(1000);
  const [bolt11Invoice, setBolt11Invoice] = useState<string | null>(null);
  const [paymentHash, setPaymentHash] = useState<string | null>(null);
  const [copiedInvoice, setCopiedInvoice] = useState<boolean>(false);
  const [pollInterval, setPollInterval] = useState<ReturnType<
    typeof setInterval
  > | null>(null);

  // Promo code state
  const [promoCodeInput, setPromoCodeInput] = useState<string>("");
  const [promoLoading, setPromoLoading] = useState<boolean>(false);
  const [promoMessage, setPromoMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleClaimPromo = async (e?: React.FormEvent): Promise<void> => {
    if (e) e.preventDefault();
    if (!promoCodeInput.trim()) return;

    setPromoLoading(true);
    setPromoMessage(null);

    const claimedCode = promoCodeInput.trim().toUpperCase();

    try {
      const res = await apiRequest<{
        success: boolean;
        message?: string;
        creditsAdded?: number;
        newBalance?: number;
        error?: string;
      }>("/api/v1/billing/claim-promo", {
        method: "POST",
        body: JSON.stringify({ code: claimedCode }),
      });

      if (res.success) {
        setPromoMessage({
          type: "success",
          text:
            res.message ||
            `Successfully claimed ${res.creditsAdded} free credits!`,
        });
        trackEvent("promo_code_claimed", {
          code: claimedCode,
          credits_added: res.creditsAdded || 0,
          new_balance: res.newBalance || 0,
        });
        setPromoCodeInput("");
        await refreshUser();
        await fetchHistory(1);
      } else {
        setPromoMessage({
          type: "error",
          text: res.error || "Failed to redeem promo code",
        });
      }
    } catch (err) {
      setPromoMessage({
        type: "error",
        text:
          err instanceof Error ? err.message : "Failed to redeem promo code",
      });
    } finally {
      setPromoLoading(false);
    }
  };

  // History state
  const [transactions, setTransactions] = useState<BillingTransactionItem[]>(
    [],
  );
  const [historySummary, setHistorySummary] = useState<{
    total_paid_sats: number;
    total_spent_sats: number;
  }>({ total_paid_sats: 0, total_spent_sats: 0 });
  const [historyPagination, setHistoryPagination] = useState<HistoryPagination>(
    {
      page: 1,
      limit: 10,
      total: 0,
      totalPages: 1,
    },
  );
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [historyLoading, setHistoryLoading] = useState<boolean>(true);

  const fetchHistory = async (page = 1, type = typeFilter): Promise<void> => {
    setHistoryLoading(true);
    try {
      let query = `/api/v1/billing/history?page=${page}&limit=${historyPagination.limit}`;
      if (type) query += `&type=${type}`;

      const res = await apiRequest<{
        success: boolean;
        transactions: BillingTransactionItem[];
        summary: { total_paid_sats: number; total_spent_sats: number };
        pagination: HistoryPagination;
      }>(query);

      if (res.success) {
        setTransactions(res.transactions || []);
        setHistorySummary(res.summary);
        setHistoryPagination(res.pagination);
      }
    } catch (_e) {
      // quiet fallback
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory(1, typeFilter);
  }, [typeFilter]);

  const fetchInvoice = async (
    amountSats: number,
    tier?: "PREMIUM" | "PAY_GO",
  ): Promise<void> => {
    setBolt11Invoice(null);
    setPaymentHash(null);

    const pubkeyParam = user?.pubkey
      ? `pubkey=${encodeURIComponent(user.pubkey)}&`
      : "";
    const tierParam = tier ? `&tier=${tier}` : "";
    const url = `/api/v1/zap/callback?${pubkeyParam}amount=${amountSats * 1000}${tierParam}`;

    try {
      trackEvent("begin_checkout", {
        value: amountSats,
        currency: "SAT",
        tier: tier || "PAY_GO",
      });

      const res = await apiRequest<{
        pr: string;
        payment_hash: string;
        success: boolean;
      }>(url);

      if (res.pr) {
        setBolt11Invoice(res.pr);
        setPaymentHash(res.payment_hash || null);
      }
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "Failed to generate Lightning invoice",
      );
    }
  };

  // Poll for payment verification
  useEffect(() => {
    if (!bolt11Invoice || !paymentHash) return;

    const interval = setInterval(async () => {
      try {
        const statusRes = await apiRequest<{
          status: string;
          settled?: boolean;
          amount_sats?: number;
        }>(
          `/api/v1/zap/status?payment_hash=${encodeURIComponent(paymentHash)}`,
        );

        if (statusRes.settled || statusRes.status === "PAID") {
          clearInterval(interval);
          const paidAmount = statusRes.amount_sats || topUpAmountSats;
          trackEvent("purchase", {
            transaction_id: paymentHash,
            value: paidAmount,
            currency: "SAT",
            items: [
              {
                item_name: "Lightning Credit Top-Up",
                price: paidAmount,
                quantity: 1,
              },
            ],
          });
          setBolt11Invoice(null);
          setPaymentHash(null);
          await refreshUser();
          await fetchHistory(1);
          alert(
            "⚡ Lightning payment verified! Your credit balance has been updated.",
          );
        }
      } catch (_e) {
        // quiet poll fallback
      }
    }, 3000);

    setPollInterval(interval);

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [bolt11Invoice, paymentHash]);

  const copyInvoiceToClipboard = (): void => {
    if (!bolt11Invoice) return;
    navigator.clipboard.writeText(bolt11Invoice);
    setCopiedInvoice(true);
    setTimeout(() => setCopiedInvoice(false), 2000);
  };

  const getTypeBadge = (type: string): JSX.Element => {
    switch (type) {
      case "TOPUP":
        return (
          <span className="inline-flex items-center gap-1 text-emerald-400 text-xs bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20 font-medium">
            <ArrowDownLeft className="w-3.5 h-3.5" /> Top-Up
          </span>
        );
      case "PREMIUM_PURCHASE":
        return (
          <span className="inline-flex items-center gap-1 text-purple-400 text-xs bg-purple-500/10 px-2.5 py-1 rounded-full border border-purple-500/20 font-medium">
            <CreditCard className="w-3.5 h-3.5" /> Premium
          </span>
        );
      case "ENDPOINT_CREATION":
        return (
          <span className="inline-flex items-center gap-1 text-indigo-400 text-xs bg-indigo-500/10 px-2.5 py-1 rounded-full border border-indigo-500/20 font-medium">
            <Layers className="w-3.5 h-3.5" /> Endpoint Fee
          </span>
        );
      case "PROMO_CLAIM":
        return (
          <span className="inline-flex items-center gap-1 text-emerald-400 text-xs bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20 font-medium">
            <Gift className="w-3.5 h-3.5" /> Promo Bonus
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-amber-400 text-xs bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20 font-medium">
            <Send className="w-3.5 h-3.5" /> Webhook Note
          </span>
        );
    }
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-white tracking-tight">
          Billing & Credits
        </h2>
        <p className="text-sm text-gray-400">
          Manage your account tier, monitor usage, top up sats, and review full
          spend history.
        </p>
      </div>

      {/* Promo Code Redemption Card */}
      <div className="bg-gradient-to-r from-purple-900/30 via-[#111827]/90 to-amber-950/20 border border-purple-500/30 rounded-2xl p-6 shadow-lg relative overflow-hidden">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-purple-400 uppercase tracking-wider bg-purple-500/10 px-2.5 py-1 rounded-full border border-purple-500/20">
              <Gift className="w-3.5 h-3.5" /> Product Hunt Launch Offer
            </div>
            <h3 className="text-lg font-bold text-white tracking-tight">
              Redeem Promo Code
            </h3>
            <p className="text-xs text-gray-300 max-w-xl">
              Have a promotional code or Product Hunt reward? Enter code{" "}
              <code className="bg-purple-950/80 text-purple-300 px-1.5 py-0.5 rounded font-mono font-bold">
                PH1000
              </code>{" "}
              to claim 1,000 free execution credits.
            </p>
          </div>

          <form
            onSubmit={handleClaimPromo}
            className="w-full md:w-auto flex flex-col sm:flex-row items-stretch gap-2.5"
          >
            <div className="relative flex-1 sm:w-64">
              <Tag className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Enter code (e.g. PH1000)"
                value={promoCodeInput}
                onChange={(e) =>
                  setPromoCodeInput(e.target.value.toUpperCase())
                }
                className="w-full bg-gray-900/80 border border-gray-700 focus:border-purple-500 rounded-xl text-sm text-white pl-10 pr-4 py-2.5 focus:outline-none focus:ring-1 focus:ring-purple-500 uppercase font-mono tracking-wider"
              />
            </div>
            <button
              type="submit"
              disabled={promoLoading || !promoCodeInput.trim()}
              className="px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {promoLoading ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Gift className="w-3.5 h-3.5" />
              )}
              Claim Credits
            </button>
          </form>
        </div>

        {promoMessage && (
          <div
            className={`mt-4 text-xs p-3 rounded-xl border font-medium ${
              promoMessage.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-rose-500/10 border-rose-500/30 text-rose-300"
            }`}
          >
            {promoMessage.text}
          </div>
        )}
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Tier Info Card */}
        <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">
              Current Tier
            </span>
            <Shield className="w-5 h-5 text-purple-400" />
          </div>
          <p className="text-2xl font-bold text-white tracking-tight">
            {user?.subscription_tier ?? "FREE"}
          </p>
          <p className="text-xs text-gray-400">
            {user?.subscription_tier === "PREMIUM"
              ? "30-Day Premium active subscription"
              : user?.subscription_tier === "PAY_GO"
                ? "Prepaid pay-per-note wallet active"
                : "Standard free tier limits"}
          </p>
        </div>

        {/* Balance Card */}
        <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">
              Lightning Balance
            </span>
            <Zap className="w-5 h-5 text-amber-400 fill-amber-400/20" />
          </div>
          <p className="text-2xl font-bold text-amber-400 font-mono">
            {user?.credit_balance ?? 0}{" "}
            <span className="text-xs text-gray-400">sats</span>
          </p>
          <button
            onClick={() => fetchInvoice(1000)}
            className="w-full py-2 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-medium rounded-xl flex items-center justify-center gap-1.5 transition-colors"
          >
            <Zap className="w-3.5 h-3.5" /> Top Up 1,000 Sats
          </button>
        </div>

        {/* Usage Meter Card */}
        <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl p-6 space-y-4">
          <span className="text-xs font-medium text-gray-400">
            Usage Progress
          </span>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-gray-300">Notes Shared</span>
                <span className="text-gray-400 font-mono">
                  {user?.total_shares_count ?? 0} / 100
                </span>
              </div>
              <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-purple-500 rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(
                      100,
                      ((user?.total_shares_count ?? 0) / 100) * 100,
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-gray-300">Webhook Endpoints</span>
                <span className="text-gray-400 font-mono">
                  {user?.total_endpoints_count ?? 0} / 2
                </span>
              </div>
              <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(
                      100,
                      ((user?.total_endpoints_count ?? 0) / 2) * 100,
                    )}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Package Selection Cards */}
      <div className="space-y-4">
        <h3 className="text-base font-semibold text-white">
          Choose Your Package
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Free Tier */}
          <div className="bg-[#111827]/60 border border-gray-800 rounded-2xl p-6 space-y-4">
            <div className="space-y-1">
              <h4 className="text-lg font-bold text-white">Free Tier</h4>
              <p className="text-2xl font-extrabold text-white">
                0{" "}
                <span className="text-xs text-gray-400 font-normal">
                  sats / mo
                </span>
              </p>
            </div>
            <ul className="space-y-2 text-xs text-gray-300">
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" /> 100 total notes
                shared
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" /> Up to 2 active
                webhook endpoints
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" /> Ephemeral key
                signing
              </li>
            </ul>
          </div>

          {/* Premium Tier */}
          <div className="bg-gradient-to-b from-purple-900/20 to-gray-900/60 border border-purple-500/40 rounded-2xl p-6 space-y-4 relative">
            <span className="absolute -top-3 right-6 px-3 py-1 bg-purple-600 text-white font-semibold text-[10px] tracking-wider uppercase rounded-full shadow-lg">
              Popular
            </span>
            <div className="space-y-1">
              <h4 className="text-lg font-bold text-white">Premium Upgrade</h4>
              <p className="text-2xl font-extrabold text-purple-300">
                $10{" "}
                <span className="text-xs text-gray-400 font-normal">
                  (~25,000 sats / 30 days)
                </span>
              </p>
            </div>
            <ul className="space-y-2 text-xs text-gray-300">
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" /> Up to 5,000 notes
                shared
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" /> Up to 10 active
                webhooks
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" /> Encrypted nsec +
                NIP-46 support
              </li>
            </ul>
            <button
              onClick={() => fetchInvoice(25000, "PREMIUM")}
              className="w-full py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-medium text-xs rounded-xl shadow-lg shadow-purple-600/20 transition-colors"
            >
              Upgrade to Premium
            </button>
          </div>

          {/* Pay-Go Tier */}
          <div className="bg-[#111827]/60 border border-gray-800 rounded-2xl p-6 space-y-4">
            <div className="space-y-1">
              <h4 className="text-lg font-bold text-white">Pay-As-You-Go</h4>
              <p className="text-2xl font-extrabold text-amber-400">
                10 sats{" "}
                <span className="text-xs text-gray-400 font-normal">
                  per note
                </span>
              </p>
            </div>
            <ul className="space-y-2 text-xs text-gray-300">
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" /> Pay only for what
                you trigger
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" /> 100 sats per new
                endpoint creation
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" /> Balance never
                expires
              </li>
            </ul>

            <div className="flex items-center gap-2 pt-2">
              <input
                type="number"
                value={topUpAmountSats}
                onChange={(e) => setTopUpAmountSats(Number(e.target.value))}
                min={100}
                className="w-24 px-3 py-2 bg-gray-900 border border-gray-800 rounded-xl text-xs text-gray-200 font-mono outline-none"
              />
              <button
                onClick={() => fetchInvoice(topUpAmountSats)}
                className="flex-1 py-2 bg-amber-600 hover:bg-amber-500 text-white font-medium text-xs rounded-xl transition-colors"
              >
                Top Up Sats
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Spend & Transaction History Section */}
      <div className="space-y-4 pt-4 border-t border-gray-800/80">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center border border-purple-500/20">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">
                Spend & Transaction History
              </h3>
              <p className="text-xs text-gray-400">
                Detailed ledger of all Lightning payments and usage charges.
              </p>
            </div>
          </div>

          {/* History summary chips */}
          <div className="flex items-center gap-3">
            <div className="px-3 py-1.5 bg-[#111827]/80 border border-gray-800 rounded-xl text-xs flex items-center gap-2">
              <span className="text-gray-400">Lifetime Paid:</span>
              <span className="text-emerald-400 font-mono font-semibold">
                +{historySummary.total_paid_sats.toLocaleString()} sats
              </span>
            </div>
            <div className="px-3 py-1.5 bg-[#111827]/80 border border-gray-800 rounded-xl text-xs flex items-center gap-2">
              <span className="text-gray-400">Lifetime Spent:</span>
              <span className="text-rose-400 font-mono font-semibold">
                -{historySummary.total_spent_sats.toLocaleString()} sats
              </span>
            </div>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {[
            { label: "All Transactions", value: "" },
            { label: "Top-Ups", value: "TOPUP" },
            { label: "Subscriptions", value: "PREMIUM_PURCHASE" },
            { label: "Endpoint Fees", value: "ENDPOINT_CREATION" },
            { label: "Webhook Usage", value: "WEBHOOK_SHARE" },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => setTypeFilter(tab.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-xl border transition-colors ${
                typeFilter === tab.value
                  ? "bg-purple-600 text-white border-purple-500 shadow-md shadow-purple-600/20"
                  : "bg-gray-900/60 text-gray-400 border-gray-800 hover:text-white hover:border-gray-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Transactions Table */}
        <div className="bg-[#111827]/70 border border-gray-800 rounded-2xl overflow-hidden shadow-xl">
          {historyLoading ? (
            <div className="p-8 text-center text-sm text-gray-400 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-purple-400" />
              <span>Loading transaction history...</span>
            </div>
          ) : transactions.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <History className="w-8 h-8 text-gray-600 mx-auto" />
              <p className="text-sm font-medium text-gray-300">
                No billing transactions found
              </p>
              <p className="text-xs text-gray-500">
                Transactions will appear here when you top up sats or trigger
                webhooks.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-gray-300">
                <thead className="bg-gray-950/80 border-b border-gray-800 text-gray-400 uppercase font-semibold text-[10px] tracking-wider">
                  <tr>
                    <th className="px-6 py-3.5">Date & Time</th>
                    <th className="px-6 py-3.5">Type</th>
                    <th className="px-6 py-3.5">Description</th>
                    <th className="px-6 py-3.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/60">
                  {transactions.map((tx) => {
                    const isCredit = tx.amount_sats > 0;
                    return (
                      <tr
                        key={tx.id}
                        className="hover:bg-gray-800/30 transition-colors"
                      >
                        <td className="px-6 py-4 font-mono text-gray-400 whitespace-nowrap">
                          {new Date(tx.created_at).toLocaleString(undefined, {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {getTypeBadge(tx.type)}
                        </td>
                        <td className="px-6 py-4">
                          <div className="space-y-0.5">
                            <p className="font-medium text-white">
                              {tx.description}
                            </p>
                            {tx.reference_id && (
                              <p className="text-[11px] font-mono text-gray-500 truncate max-w-xs">
                                Ref: {tx.reference_id}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right font-mono font-bold whitespace-nowrap">
                          <span
                            className={
                              isCredit ? "text-emerald-400" : "text-rose-400"
                            }
                          >
                            {isCredit
                              ? `+${tx.amount_sats.toLocaleString()}`
                              : tx.amount_sats.toLocaleString()}{" "}
                            <span className="text-gray-500 font-normal text-[10px]">
                              sats
                            </span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* History Pagination Footer */}
          {historyPagination.totalPages > 1 && (
            <div className="bg-gray-950/60 border-t border-gray-800 px-6 py-3.5 flex items-center justify-between">
              <span className="text-xs text-gray-400">
                Page {historyPagination.page} of {historyPagination.totalPages}{" "}
                ({historyPagination.total} total)
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={historyPagination.page <= 1}
                  onClick={() => fetchHistory(historyPagination.page - 1)}
                  className="p-1.5 bg-gray-900 border border-gray-800 rounded-lg text-gray-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  disabled={
                    historyPagination.page >= historyPagination.totalPages
                  }
                  onClick={() => fetchHistory(historyPagination.page + 1)}
                  className="p-1.5 bg-gray-900 border border-gray-800 rounded-lg text-gray-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Lightning Bolt11 Invoice Modal */}
      {bolt11Invoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-[#111827] border border-gray-800 rounded-2xl p-6 space-y-5 shadow-2xl relative">
            <button
              onClick={() => {
                if (pollInterval) clearInterval(pollInterval);
                setBolt11Invoice(null);
              }}
              className="absolute top-4 right-4 p-1 text-gray-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-1">
              <div className="w-10 h-10 rounded-full bg-amber-500/10 text-amber-400 flex items-center justify-center mx-auto mb-2">
                <QrCode className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white">
                Pay Lightning Invoice
              </h3>
              <p className="text-xs text-gray-400">
                Scan QR Code with any Lightning Wallet
              </p>
            </div>

            {/* QR Code Container */}
            <div className="bg-white p-4 rounded-xl flex items-center justify-center mx-auto shadow-inner">
              <QRCodeSVG value={bolt11Invoice} size={200} />
            </div>

            {/* Bolt11 string copy block */}
            <div className="bg-gray-950 p-2.5 rounded-xl border border-gray-800 flex items-center justify-between gap-2 text-xs">
              <span className="truncate text-gray-400 font-mono">
                {bolt11Invoice}
              </span>
              <button
                onClick={copyInvoiceToClipboard}
                className="p-1.5 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-lg shrink-0"
                title="Copy Lightning Invoice"
              >
                {copiedInvoice ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Polling Indicator */}
            <div className="flex items-center justify-center gap-2 text-xs text-amber-400 font-mono animate-pulse">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Waiting for Lightning payment...</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
