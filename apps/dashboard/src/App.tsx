import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { AppLayout } from "./components/layout/AppLayout";
import { LoginPage } from "./pages/LoginPage";
import { DashboardOverview } from "./pages/DashboardOverview";
import { RulesListingPage } from "./pages/RulesListingPage";
import { RuleEditorPage } from "./pages/RuleEditorPage";
import { LogExplorerPage } from "./pages/LogExplorerPage";
import { BillingPage } from "./pages/BillingPage";
import { ProfilePage } from "./pages/ProfilePage";
import { SuperAdminPage } from "./pages/SuperAdminPage";
import { AdminUserProfilePage } from "./pages/AdminUserProfilePage";

import { apiRequest } from "./lib/api";

const PromoAutoClaimer: React.FC = () => {
  const { isAuthenticated, refreshUser } = useAuth();

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    const promo = params.get("promo");

    if (promo) {
      sessionStorage.setItem("pending_promo_code", promo.toUpperCase());
    } else if (ref && ref.toLowerCase() === "producthunt") {
      sessionStorage.setItem("pending_promo_code", "PH1000");
    }
  }, []);

  React.useEffect(() => {
    if (!isAuthenticated) return;

    const pendingCode = sessionStorage.getItem("pending_promo_code");
    if (!pendingCode) return;

    const autoClaim = async (): Promise<void> => {
      try {
        const res = await apiRequest<{ success: boolean }>(
          "/api/v1/billing/claim-promo",
          {
            method: "POST",
            body: JSON.stringify({ code: pendingCode }),
          },
        );

        sessionStorage.removeItem("pending_promo_code");
        if (res.success) {
          await refreshUser();
        }
      } catch (_e) {
        sessionStorage.removeItem("pending_promo_code");
      }
    };

    autoClaim();
  }, [isAuthenticated]);

  return null;
};

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0B0F19] flex items-center justify-center text-sm text-gray-500 font-mono">
        Authenticating session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <PromoAutoClaimer />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardOverview />} />
            <Route path="rules" element={<RulesListingPage />} />
            <Route path="rules/new" element={<RuleEditorPage />} />
            <Route path="rules/:id/edit" element={<RuleEditorPage />} />
            <Route path="logs" element={<LogExplorerPage />} />
            <Route path="billing" element={<BillingPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="admin" element={<SuperAdminPage />} />
            <Route
              path="admin/users/:pubkey"
              element={<AdminUserProfilePage />}
            />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
