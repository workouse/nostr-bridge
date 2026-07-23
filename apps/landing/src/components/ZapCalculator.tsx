import React, { useState } from "react";
import { Zap, Calculator, ShieldAlert } from "lucide-react";

export const ZapCalculator: React.FC = () => {
  const [notes, setNotes] = useState<number>(1000);
  const [rules, setRules] = useState<number>(3);

  // Pay-Go calculations: 10 sats per note, 100 sats per endpoint rule
  const payGoSats = notes * 10 + rules * 100;
  // Estimated USD based on ~30,000 sats = $10 ($1 = ~3,000 sats)
  const payGoUSD = (payGoSats / 3000).toFixed(2);

  // Tier evaluations
  const isFreeEligible = notes <= 100 && rules <= 2;
  const isPremiumEligible = notes <= 5000 && rules <= 10;

  return (
    <div
      id="calculator"
      className="py-20 bg-brand-dark/50 border-y border-brand-border/40"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-accent/10 border border-brand-accent/20 text-xs font-semibold text-brand-accent">
            <Calculator className="w-3.5 h-3.5" />
            <span>Interactive Fee Estimation</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Zap Billing Calculator
          </h2>
          <p className="text-slate-400 text-base">
            Simulate your monthly usage and find the most cost-effective tier
            for your webhook automation needs.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Controls Slider */}
          <div className="lg:col-span-6 glass-panel p-6 sm:p-8 rounded-2xl border border-brand-border/80 space-y-8">
            {/* Slider 1: Notes */}
            <div className="space-y-3">
              <div className="flex justify-between items-center text-sm font-semibold">
                <span className="text-slate-200">Monthly Notes Shared</span>
                <span className="text-brand-accent font-bold text-lg">
                  {notes.toLocaleString()} notes
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="25000"
                step="50"
                value={notes}
                onChange={(e) => setNotes(Number(e.target.value))}
                className="w-full h-2 bg-brand-card rounded-lg appearance-none cursor-pointer accent-brand-accent"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-mono">
                <span>10 notes</span>
                <span>5,000</span>
                <span>25,000 notes</span>
              </div>
            </div>

            {/* Slider 2: Endpoints */}
            <div className="space-y-3 pt-4 border-t border-brand-border/60">
              <div className="flex justify-between items-center text-sm font-semibold">
                <span className="text-slate-200">Active Webhook Endpoints</span>
                <span className="text-brand-accent font-bold text-lg">
                  {rules} rules
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="20"
                step="1"
                value={rules}
                onChange={(e) => setRules(Number(e.target.value))}
                className="w-full h-2 bg-brand-card rounded-lg appearance-none cursor-pointer accent-brand-accent"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-mono">
                <span>1 endpoint</span>
                <span>10 rules</span>
                <span>20 rules</span>
              </div>
            </div>

            {/* Summary metrics */}
            <div className="p-4 rounded-xl bg-brand-card/80 border border-brand-border/60 space-y-2">
              <div className="text-xs text-slate-400 font-medium">
                Selected Parameters Summary
              </div>
              <div className="text-xs text-slate-300 flex justify-between">
                <span>Monthly Note Volume:</span>
                <span className="font-bold text-white">
                  {notes.toLocaleString()}
                </span>
              </div>
              <div className="text-xs text-slate-300 flex justify-between">
                <span>Endpoint Rule Configs:</span>
                <span className="font-bold text-white">{rules}</span>
              </div>
            </div>
          </div>

          {/* Right Column: Tier Comparison Cards */}
          <div className="lg:col-span-6 space-y-4">
            {/* Free Tier Card */}
            <div
              className={`p-5 rounded-xl border transition-all ${isFreeEligible ? "bg-brand-card/90 border-brand-success/50 shadow-lg shadow-brand-success/10" : "bg-brand-card/40 border-brand-border/40 opacity-70"}`}
            >
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-bold text-white text-lg flex items-center gap-2">
                    <span>Free Tier</span>
                    {isFreeEligible && (
                      <span className="px-2 py-0.5 rounded text-[10px] uppercase font-extrabold bg-brand-success/20 text-brand-success">
                        Fits your usage
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    Up to 100 notes & 2 webhooks free forever.
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xl font-extrabold text-brand-success">
                    0 sats
                  </div>
                  <div className="text-[11px] text-slate-400">$0.00 / mo</div>
                </div>
              </div>
              {!isFreeEligible && (
                <div className="mt-3 flex items-center gap-1.5 text-xs text-amber-400">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>
                    Exceeds Free limits (100 notes or 2 endpoints max)
                  </span>
                </div>
              )}
            </div>

            {/* Premium Tier Card */}
            <div
              className={`p-5 rounded-xl border transition-all ${isPremiumEligible && !isFreeEligible ? "bg-brand-card/90 border-brand-accent shadow-lg shadow-brand-accent/20" : "bg-brand-card/50 border-brand-border/50"}`}
            >
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-bold text-white text-lg flex items-center gap-2">
                    <span>Premium Subscription</span>
                    {isPremiumEligible && !isFreeEligible && (
                      <span className="px-2 py-0.5 rounded text-[10px] uppercase font-extrabold bg-brand-accent/20 text-brand-accent">
                        Best Value
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    Fixed rate up to 5,000 notes & 10 webhooks.
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xl font-extrabold text-white">
                    $10.00
                  </div>
                  <div className="text-[11px] text-slate-400">
                    ~30,000 sats / 30 days
                  </div>
                </div>
              </div>
            </div>

            {/* Pay-Go Tier Card */}
            <div
              className={`p-5 rounded-xl border transition-all ${!isPremiumEligible ? "bg-brand-card/90 border-emerald-500 shadow-lg shadow-emerald-500/20" : "bg-brand-card/50 border-brand-border/50"}`}
            >
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-bold text-white text-lg flex items-center gap-2">
                    <Zap className="w-4 h-4 text-emerald-400" />
                    <span>Pay-As-You-Go Wallet</span>
                    {!isPremiumEligible && (
                      <span className="px-2 py-0.5 rounded text-[10px] uppercase font-extrabold bg-emerald-500/20 text-emerald-400">
                        High Volume
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    10 sats / note published + 100 sats / rule created.
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xl font-extrabold text-emerald-400">
                    {payGoSats.toLocaleString()} sats
                  </div>
                  <div className="text-[11px] text-slate-400">
                    ~${payGoUSD} USD
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
