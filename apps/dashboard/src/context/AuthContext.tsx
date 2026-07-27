import React, { createContext, useContext, useState, useEffect } from "react";
import type { User } from "@nostrbridge/shared";
import { fetchNostrProfile, type NostrUserProfile } from "@nostrbridge/nostr";
import { apiRequest, getStoredToken, removeStoredToken } from "../lib/api";
import { loginWithNostrExtension } from "../lib/nostr-auth";
import { initAttribution, trackEvent, setGAUser } from "../lib/analytics";

interface AuthContextType {
  user: User | null;
  userProfile: NostrUserProfile | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: () => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<NostrUserProfile | null>(null);
  const [token, setToken] = useState<string | null>(getStoredToken());
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    initAttribution();
  }, []);

  const loadProfile = async (pubkey: string): Promise<void> => {
    try {
      const prof = await fetchNostrProfile(pubkey);
      if (prof) {
        setUserProfile(prof);
      }
    } catch (_e) {
      // Fallback
    }
  };

  const refreshUser = async (): Promise<void> => {
    const currentToken = getStoredToken();
    if (!currentToken) {
      setUser(null);
      setUserProfile(null);
      setToken(null);
      setIsLoading(false);
      return;
    }

    try {
      const res = await apiRequest<{ success: boolean; user: User }>(
        "/api/v1/auth/me",
      );
      if (res.success && res.user) {
        setUser(res.user);
        setToken(currentToken);
        setGAUser(res.user.pubkey);
        loadProfile(res.user.pubkey);
      } else {
        removeStoredToken();
        setUser(null);
        setUserProfile(null);
        setToken(null);
      }
    } catch (_err) {
      removeStoredToken();
      setUser(null);
      setUserProfile(null);
      setToken(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = async (): Promise<void> => {
    setIsLoading(true);
    try {
      const res = await loginWithNostrExtension();
      setUser(res.user);
      setToken(res.token);
      setGAUser(res.user.pubkey);
      trackEvent("login", {
        method: "nip07_extension",
        user_id: res.user.pubkey,
      });
      loadProfile(res.user.pubkey);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = (): void => {
    removeStoredToken();
    setUser(null);
    setUserProfile(null);
    setToken(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        token,
        isLoading,
        isAuthenticated: Boolean(user && token),
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
