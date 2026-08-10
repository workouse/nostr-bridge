import React from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Webhook,
  FileText,
  CreditCard,
  Zap,
  User as UserIcon,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";

export const Sidebar: React.FC = () => {
  const { user } = useAuth();

  const superAdminEnv = import.meta.env.VITE_SUPER_ADMIN_PUBKEYS || "";
  const superAdmins = superAdminEnv
    .split(",")
    .map((k: string) => k.trim().toLowerCase())
    .filter(Boolean);
  const isSuperAdmin = user && superAdmins.includes(user.pubkey.toLowerCase());

  const navItems = [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Webhook Rules", path: "/dashboard/rules", icon: Webhook },
    { label: "Execution Logs", path: "/dashboard/logs", icon: FileText },
    {
      label: "Billing & Credits",
      path: "/dashboard/billing",
      icon: CreditCard,
    },
    { label: "User Profile", path: "/dashboard/profile", icon: UserIcon },
  ];

  if (isSuperAdmin) {
    navItems.push({
      label: "Super Admin",
      path: "/dashboard/admin",
      icon: Zap, // Reusing Zap icon for Admin
    });
  }

  return (
    <aside className="w-64 bg-[#0F172A]/80 backdrop-blur-md border-r border-gray-800/60 flex flex-col justify-between h-screen sticky top-0 z-30">
      <div>
        {/* Brand Header */}
        <div className="h-16 flex items-center px-6 border-b border-gray-800/60 gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-purple-500/20">
            <Zap className="w-5 h-5 text-white fill-white" />
          </div>
          <div>
            <h1 className="font-bold text-lg text-white tracking-tight leading-none">
              Nostr<span className="text-purple-400">Bridge</span>
            </h1>
            <span className="text-[10px] text-gray-400 uppercase tracking-widest font-mono">
              Webhook Engine
            </span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-4 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/dashboard"}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 ${
                    isActive
                      ? "bg-purple-600/20 text-purple-300 border border-purple-500/30 shadow-inner"
                      : "text-gray-400 hover:text-gray-200 hover:bg-gray-800/40"
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Footer info */}
      <div className="p-4 border-t border-gray-800/60 text-xs text-gray-500 flex items-center justify-between">
        <span>v0.1.0 (Edge API)</span>
        <span className="inline-flex items-center gap-1 text-emerald-400 font-mono text-[11px]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          Connected
        </span>
      </div>
    </aside>
  );
};
