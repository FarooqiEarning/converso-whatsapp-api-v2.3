"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { apiClient } from "@/lib/api-client";
import type { User, Organization } from "@/types";

interface AuthContextType {
  token: string | null;
  user: User | null;
  organizations: Organization[];
  activeOrg: Organization | null;
  loading: boolean;
  login: (token: string, refreshToken: string, user: User, orgs: Organization[]) => void;
  logout: () => void;
  setActiveOrg: (org: Organization | null) => void;
  refreshOrgs: (orgs: Organization[]) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeOrg, setActiveOrgState] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);
  const refreshTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Auto-refresh token before it expires (every 12 minutes for a 15-minute token)
  const scheduleTokenRefresh = useCallback((currentToken: string) => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = setTimeout(async () => {
      try {
        const refreshToken = localStorage.getItem("saas_refresh_token");
        if (!refreshToken) return;
        const response = await fetch("https://whatsapp.api.conversoempire.world/saas/auth/refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (response.ok) {
          const data = await response.json();
          setToken(data.token);
          localStorage.setItem("saas_token", data.token);
          if (data.refreshToken) {
            localStorage.setItem("saas_refresh_token", data.refreshToken);
          }
          scheduleTokenRefresh(data.token);
        } else {
          logout();
        }
      } catch {
        console.error("Token refresh failed");
      }
    }, 12 * 60 * 1000); // 12 minutes
  }, []);

  useEffect(() => {
    const storedToken = localStorage.getItem("saas_token");
    const storedUser = localStorage.getItem("saas_user");
    const storedOrgs = localStorage.getItem("saas_orgs");
    const storedActiveOrgId = localStorage.getItem("saas_active_org_id");

    if (storedToken && storedUser && storedOrgs) {
      try {
        const parsedUser = JSON.parse(storedUser);
        const parsedOrgs = JSON.parse(storedOrgs);
        setToken(storedToken);
        setUser(parsedUser);
        setOrganizations(parsedOrgs);
        const foundActive = parsedOrgs.find((o: Organization) => o.id === storedActiveOrgId);
        setActiveOrgState(foundActive || parsedOrgs[0] || null);
        scheduleTokenRefresh(storedToken);
      } catch {
        logout();
      }
    }
    setLoading(false);
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, [scheduleTokenRefresh]);

  const login = (newToken: string, newRefreshToken: string, newUser: User, newOrgs: Organization[]) => {
    setToken(newToken);
    setUser(newUser);
    setOrganizations(newOrgs);
    localStorage.setItem("saas_token", newToken);
    localStorage.setItem("saas_refresh_token", newRefreshToken);
    localStorage.setItem("saas_user", JSON.stringify(newUser));
    localStorage.setItem("saas_orgs", JSON.stringify(newOrgs));
    const defaultOrg = newOrgs[0] || null;
    setActiveOrgState(defaultOrg);
    if (defaultOrg) localStorage.setItem("saas_active_org_id", defaultOrg.id);
    scheduleTokenRefresh(newToken);
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setOrganizations([]);
    setActiveOrgState(null);
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    localStorage.removeItem("saas_token");
    localStorage.removeItem("saas_refresh_token");
    localStorage.removeItem("saas_user");
    localStorage.removeItem("saas_orgs");
    localStorage.removeItem("saas_active_org_id");
  };

  const setActiveOrg = (org: Organization | null) => {
    setActiveOrgState(org);
    if (org) {
      localStorage.setItem("saas_active_org_id", org.id);
    } else {
      localStorage.removeItem("saas_active_org_id");
    }
  };

  const refreshOrgs = (orgs: Organization[]) => {
    setOrganizations(orgs);
    localStorage.setItem("saas_orgs", JSON.stringify(orgs));
    if (activeOrg) {
      const exists = orgs.find((o) => o.id === activeOrg.id);
      if (!exists) {
        setActiveOrg(orgs[0] || null);
      } else {
        setActiveOrg({ ...activeOrg, role: exists.role });
      }
    } else {
      setActiveOrg(orgs[0] || null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ token, user, organizations, activeOrg, loading, login, logout, setActiveOrg, refreshOrgs }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};
