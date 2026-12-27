import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import { useAuth0 } from "@auth0/auth0-react";
import { api, setTokenGetter } from "../api";

const AuthContext = createContext(null);

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const {
    isAuthenticated,
    isLoading,
    error: auth0Error,
    user: auth0User,
    loginWithRedirect,
    logout: auth0Logout,
    getAccessTokenSilently,
  } = useAuth0();

  const [profile, setProfile] = useState(null);
  const [syncing, setSyncing] = useState(true);
  const [syncError, setSyncError] = useState(null);
  const [syncAttempt, setSyncAttempt] = useState(0);

  const retrySync = useCallback(() => {
    setSyncError(null);
    setSyncAttempt((count) => count + 1);
  }, []);

  /*
   * Give api.js access to the Auth0 access token.
   */
  useEffect(() => {
    setTokenGetter(() => getAccessTokenSilently());
  }, [getAccessTokenSilently]);

  /*
   * Sync Auth0 user with MongoDB.
   */
  useEffect(() => {
    if (isLoading) {
      return;
    }

    if (!isAuthenticated) {
      setProfile(null);
      setSyncError(null);
      setSyncing(false);
      return;
    }

    // Set active session marker immediately upon authentication
    sessionStorage.setItem("interngate_session_active", "true");

    if (!auth0User) {
      setSyncError("Could not load your Auth0 user profile. Please sign in again.");
      setSyncing(false);
      return;
    }

    let cancelled = false;
    setSyncing(true);
    setSyncError(null);

    const preferredRole = localStorage.getItem("preferred_role") || undefined;

    api
      .sync({
        name: auth0User.name || "",
        email: auth0User.email || "",
        role: preferredRole,
      })
      .then(({ user }) => {
        if (cancelled) return;
        sessionStorage.setItem("interngate_session_active", "true");
        console.log("MongoDB user profile:", user);
        setProfile(user);
        setSyncError(null);
        localStorage.removeItem("preferred_role");
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Profile sync failed (backend might be offline or misconfigured):", error);
        setProfile(null);
        setSyncError(
          error?.message ||
            "Could not connect to the InternGate server. Please try again."
        );
      })
      .finally(() => {
        if (!cancelled) setSyncing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isLoading, auth0User, syncAttempt]);

  /*
   * Update profile locally after editing profile settings.
   */
  function updateUser(partial) {
    setProfile((previous) => {
      if (!previous) {
        return previous;
      }

      return {
        ...previous,
        ...partial,
      };
    });
  }

  /*
   * Auth0 logout.
   */
  function logout() {
    sessionStorage.removeItem("interngate_session_active");
    sessionStorage.clear();
    localStorage.removeItem("preferred_role");
    localStorage.removeItem("pending_login_options");
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith("@@auth0spajs@@")) {
        localStorage.removeItem(key);
      }
    });
    setProfile(null);

    auth0Logout({
      logoutParams: {
        returnTo: window.location.origin,
      },
    });

    return Promise.resolve();
  }

  /*
   * Loading continues until Auth0 and MongoDB profile are ready.
   */
  const loading =
    isLoading ||
    (isAuthenticated && syncing);

  /*
   * IMPORTANT:
   * This role comes from MongoDB.
   */
  const role = profile?.role || null;

  return (
    <AuthContext.Provider
      value={{
        user: profile,
        role,
        loading,
        syncError,
        auth0Error: auth0Error?.message || null,
        retrySync,
        loginWithRedirect,
        updateUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}