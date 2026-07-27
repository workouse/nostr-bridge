import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Gift, ExternalLink, X } from "lucide-react";

export const ProductHuntBanner: React.FC = () => {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    return localStorage.getItem("ph_banner_dismissed") === "true";
  });

  if (dismissed) return null;

  const handleDismiss = (): void => {
    localStorage.setItem("ph_banner_dismissed", "true");
    setDismissed(true);
  };

  return (
    <div className="bg-gradient-to-r from-purple-900/90 via-indigo-900/90 to-purple-950/90 text-white text-xs py-2 px-4 border-b border-purple-500/30 flex items-center justify-between gap-4 sticky top-0 z-30 shadow-md">
      <div className="flex items-center gap-2.5 overflow-hidden">
        <span className="bg-purple-500/20 text-purple-300 font-bold px-2 py-0.5 rounded-full border border-purple-400/30 text-[10px] tracking-wider uppercase flex items-center gap-1 shrink-0">
          <Gift className="w-3 h-3 text-purple-300" /> Launch Special
        </span>
        <span className="truncate text-gray-200 font-medium">
          🚀 We are live on Product Hunt! Use code{" "}
          <code className="bg-purple-950 text-purple-200 font-mono font-bold px-1.5 py-0.5 rounded border border-purple-500/40">
            PH1000
          </code>{" "}
          to claim 1,000 free execution credits.
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <Link
          to="/dashboard/billing"
          className="bg-purple-500 hover:bg-purple-400 text-white px-2.5 py-1 rounded-md font-semibold transition-colors flex items-center gap-1"
        >
          Claim Credits
        </Link>
        <a
          href="https://www.producthunt.com/posts/nostrbridge"
          target="_blank"
          rel="noopener noreferrer"
          className="text-purple-200 hover:text-white underline font-medium flex items-center gap-1 hidden sm:flex"
        >
          Product Hunt <ExternalLink className="w-3 h-3" />
        </a>
        <button
          onClick={handleDismiss}
          className="text-gray-400 hover:text-white p-1 rounded-md transition-colors"
          title="Dismiss banner"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
