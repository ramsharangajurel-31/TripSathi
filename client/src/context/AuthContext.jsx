import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

import { AuthContext } from "../hooks/useAuth";
import { ROLES } from "../data/demoUsers";
import { SESSION_ENDED_EVENT, toApiError } from "../services/api";
import { resetUserData } from "../services/userData";
import {
  changePasswordRequest,
  fetchCurrentUser,
  loginRequest,
  logoutRequest,
  registerRequest,
  updateProfileRequest,
} from "../services/authApi";

// ==========================================================================
// Authentication, now backed by the real server.
//
// The public API of useAuth() is unchanged, so no page had to change:
//   user, isAuthenticated, isAdmin, login, register, logout,
//   updateProfile, changePassword
// New: `loading` is true until the first "who am I?" answer arrives, so
// route guards wait instead of flashing the login page on a page refresh.
//
// The login itself lives in httpOnly cookies set by the server. This file
// only keeps the public user object in memory. Cached per-user data (the
// trip list, later the notifications) is cleared on every login, logout and
// ended session.
// ==========================================================================

// Turns a failed request into the { ok:false, error, field } shape pages use.
function failure(error) {
  const info = toApiError(error);

  if (info.code === "EMAIL_TAKEN") {
    return { ok: false, field: "email", error: info.message };
  }

  return {
    ok: false,
    error: info.message,
    ...(info.firstField ? { field: info.firstField } : {}),
  };
}

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pendingLogout, setPendingLogout] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const hadUser = useRef(false);

  useEffect(() => {
    hadUser.current = Boolean(user);
  }, [user]);

  // First load: is there a valid session cookie? (The Axios layer quietly
  // refreshes an expired access cookie before giving up.)
  useEffect(() => {
    let ignore = false;

    fetchCurrentUser()
      .then((current) => {
        if (!ignore) setUser(current);
      })
      .catch(() => {
        if (!ignore) setUser(null);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, []);

  // The server ended the session (refresh failed, account deactivated...).
  useEffect(() => {
    const handleEnded = () => {
      if (hadUser.current) {
        toast.info("Your session has ended. Please log in again.");
      }
      resetUserData();
      setUser(null);
    };
    window.addEventListener(SESSION_ENDED_EVENT, handleEnded);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, handleEnded);
  }, []);

  // While a logout is in progress and the home page is already showing, the
  // visitor counts as signed out straight away.
  const effectiveUser = pendingLogout && location.pathname === "/" ? null : user;

  // ---------- Actions ----------

  // `remember` is accepted for compatibility with the old demo build. The
  // server decides how long a session lasts (refresh cookie lifetime).
  const login = useCallback(async (email, password) => {
    try {
      const signedIn = await loginRequest(email, password);
      resetUserData();
      setUser(signedIn);
      return { ok: true, user: signedIn };
    } catch (error) {
      return failure(error);
    }
  }, []);

  const register = useCallback(async ({ fullName, email, phone, password }) => {
    try {
      const created = await registerRequest({ fullName, email, phone, password });
      resetUserData();
      setUser(created);
      return { ok: true, user: created };
    } catch (error) {
      return failure(error);
    }
  }, []);

  // Two steps: go to the home page FIRST, then end the session once the
  // location has really changed. Clearing it earlier would let the route
  // guard of the page being left redirect to /login.
  const logout = useCallback(() => {
    setPendingLogout(true);
    navigate("/");
  }, [navigate]);

  useEffect(() => {
    if (!pendingLogout || location.pathname !== "/") return undefined;

    const timer = window.setTimeout(async () => {
      try {
        await logoutRequest(); // the server ends the session and clears cookies
      } catch {
        // Even if the call fails, this browser is treated as signed out.
      }
      resetUserData();
      setUser(null);
      setPendingLogout(false);
    }, 0);

    return () => window.clearTimeout(timer);
  }, [pendingLogout, location.pathname]);

  const updateProfile = useCallback(
    async ({ fullName, email, phone, location: place, currentPassword }) => {
      if (!user) return { ok: false, error: "You need to be logged in." };

      const changes = {
        fullName: fullName.trim(),
        phone,
        location: (place || "").trim(),
      };

      // Only send the email when it really changes (that needs the password).
      const cleanEmail = (email || "").trim().toLowerCase();
      if (cleanEmail !== user.email) {
        changes.email = cleanEmail;
        changes.currentPassword = currentPassword || undefined;
      }

      try {
        const updated = await updateProfileRequest(changes);
        setUser(updated);
        return { ok: true, user: updated };
      } catch (error) {
        return failure(error);
      }
    },
    [user]
  );

  const changePassword = useCallback(
    async (currentPassword, newPassword) => {
      if (!user) return { ok: false, error: "You need to be logged in." };

      try {
        // The server ends every OTHER session and keeps this device signed in.
        const updated = await changePasswordRequest(currentPassword, newPassword);
        setUser(updated);
        return { ok: true };
      } catch (error) {
        return failure(error);
      }
    },
    [user]
  );

  // Saves the travel preferences from the welcome questions (interests, budget
  // level, pace). Passing null removes them.
  const savePreferences = useCallback(
    async (travelPreferences) => {
      if (!user) return { ok: false, error: "You need to be logged in." };

      try {
        const updated = await updateProfileRequest({ travelPreferences });
        setUser(updated);
        return { ok: true, user: updated };
      } catch (error) {
        return failure(error);
      }
    },
    [user]
  );

  // Lets the travel assistant use the saved preferences (on by default).
  const saveAssistantSetting = useCallback(
    async (aiPersonalization) => {
      if (!user) return { ok: false, error: "You need to be logged in." };

      try {
        const updated = await updateProfileRequest({ aiPersonalization });
        setUser(updated);
        return { ok: true, user: updated };
      } catch (error) {
        return failure(error);
      }
    },
    [user]
  );

  // Re-reads the signed-in user (after the email is verified, say).
  const refreshUser = useCallback(async () => {
    try {
      setUser(await fetchCurrentUser());
    } catch {
      /* keep the current user */
    }
  }, []);

  const value = useMemo(
    () => ({
      user: effectiveUser,
      loading,
      isAuthenticated: Boolean(effectiveUser),
      isAdmin: effectiveUser ? effectiveUser.role === ROLES.admin : false,
      login,
      register,
      logout,
      updateProfile,
      savePreferences,
      saveAssistantSetting,
      changePassword,
      refreshUser,
    }),
    [effectiveUser, loading, login, register, logout, updateProfile, savePreferences, saveAssistantSetting, changePassword, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}