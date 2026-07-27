import React, { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useNip07Extension } from "../hooks/useNip07Extension";
import {
  Zap,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  ExternalLink,
  KeyRound,
  RefreshCw,
} from "lucide-react";

export const LoginPage: React.FC = () => {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [isSigning, setIsSigning] = useState<boolean>(false);
  const {
    isAvailable: extensionAvailable,
    isChecking,
    checkExtension,
  } = useNip07Extension();

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleLogin = async (): Promise<void> => {
    setError(null);
    // Dynamic re-check in case window.nostr was injected right before user clicked
    const available = checkExtension();
    if (!available) {
      setError(
        "No NIP-07 Nostr extension (nos2x, Alby, Amber) detected. If using Brave or nos2x, ensure extension site permissions are enabled and click Re-check.",
      );
      return;
    }

    setIsSigning(true);
    try {
      await login();
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setIsSigning(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] flex items-center justify-center p-4 relative overflow-hidden">
      {/* Glow background effects */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-purple-600/15 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-[300px] h-[300px] bg-indigo-600/10 rounded-full blur-[100px] pointer-events-none" />

      <div className="w-full max-w-md bg-[#111827]/80 backdrop-blur-xl border border-gray-800 rounded-2xl p-8 shadow-2xl relative z-10 space-y-6">
        {/* Header Branding */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-500 shadow-lg shadow-purple-500/25 mb-2">
            <Zap className="w-7 h-7 text-white fill-white" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            NostrBridge Dashboard
          </h1>
          <p className="text-sm text-gray-400">
            Cryptographically authenticating via NIP-07 Nostr extension
          </p>
        </div>

        {/* Extension Status Badge */}
        <div
          className={`p-4 rounded-xl border flex items-start gap-3 text-xs ${
            extensionAvailable
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-amber-500/10 border-amber-500/30 text-amber-300"
          }`}
        >
          {extensionAvailable ? (
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 w-full">
            <div className="flex items-center justify-between">
              <p className="font-semibold">
                {extensionAvailable
                  ? "Nostr Extension Detected"
                  : isChecking
                    ? "Checking for Nostr Extension..."
                    : "No Nostr Extension Found"}
              </p>
              {!extensionAvailable && (
                <button
                  type="button"
                  onClick={() => checkExtension()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[11px] font-medium transition-colors"
                  title="Re-check for window.nostr extension"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${isChecking ? "animate-spin" : ""}`}
                  />
                  Re-check
                </button>
              )}
            </div>
            <p className="text-gray-400 leading-relaxed">
              {extensionAvailable
                ? "Your browser extension (nos2x / Alby / Amber) is ready to sign your NIP-98 auth event."
                : "Install a NIP-07 extension to sign in. If using Brave or nos2x, make sure the extension is enabled for this site."}
            </p>
            {!extensionAvailable && (
              <div className="pt-1 flex items-center gap-3">
                <a
                  href="https://getalby.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 font-medium underline"
                >
                  Get Alby Extension <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Action Button */}
        <button
          onClick={handleLogin}
          disabled={isSigning}
          className="w-full py-3.5 px-4 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-xl shadow-lg shadow-purple-600/20 flex items-center justify-center gap-2 transition-all duration-200"
        >
          {isSigning ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Requesting Signature...</span>
            </>
          ) : (
            <>
              <KeyRound className="w-4 h-4" />
              <span>Login with Nostr Extension</span>
              <ArrowRight className="w-4 h-4 ml-1" />
            </>
          )}
        </button>

        {/* Auth Explainer */}
        <div className="pt-4 border-t border-gray-800 text-center text-xs text-gray-500 space-y-1">
          <p>NostrBridge uses **NIP-98** HTTP authorization.</p>
          <p>No password or nsec key is ever transmitted during login.</p>
        </div>
      </div>
    </div>
  );
};
