import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { io } from 'socket.io-client';

const RoleSessionContext = createContext(null);

function readStorage(role) {
  const isFresh =
    typeof window !== 'undefined' && window.location.search.indexOf('fresh=1') !== -1;
  const sToken = sessionStorage.getItem(`orvba_${role}_token`);
  const sRefresh = sessionStorage.getItem(`orvba_${role}_refresh`);
  const sProfile = sessionStorage.getItem(`orvba_${role}_profile`);
  if (sToken) {
    return {
      token: sToken,
      refreshToken: sRefresh || null,
      profile: sProfile ? JSON.parse(sProfile) : null
    };
  }
  if (!isFresh) {
    const lToken = localStorage.getItem(`orvba_remember_${role}_token`);
    const lRefresh = localStorage.getItem(`orvba_remember_${role}_refresh`);
    const lProfile = localStorage.getItem(`orvba_remember_${role}_profile`);
    if (lToken) {
      sessionStorage.setItem(`orvba_${role}_token`, lToken);
      if (lRefresh) sessionStorage.setItem(`orvba_${role}_refresh`, lRefresh);
      if (lProfile) sessionStorage.setItem(`orvba_${role}_profile`, lProfile);
      return {
        token: lToken,
        refreshToken: lRefresh || null,
        profile: lProfile ? JSON.parse(lProfile) : null
      };
    }
  }
  return { token: null, refreshToken: null, profile: null };
}

export function RoleSessionProvider({ children }) {
  const [sessions, setSessions] = useState(() => ({
    user: readStorage('user'),
    mechanic: readStorage('mechanic'),
    admin: readStorage('admin')
  }));

  const saveSession = useCallback((role, token, refreshToken, profile, remember = false) => {
    sessionStorage.setItem(`orvba_${role}_token`, token);
    if (refreshToken) sessionStorage.setItem(`orvba_${role}_refresh`, refreshToken);
    if (profile) sessionStorage.setItem(`orvba_${role}_profile`, JSON.stringify(profile));
    if (remember) {
      localStorage.setItem(`orvba_remember_${role}_token`, token);
      if (refreshToken) localStorage.setItem(`orvba_remember_${role}_refresh`, refreshToken);
      if (profile) localStorage.setItem(`orvba_remember_${role}_profile`, JSON.stringify(profile));
    }
    setSessions((prev) => ({
      ...prev,
      [role]: { token, refreshToken: refreshToken || prev[role].refreshToken, profile }
    }));
  }, []);

  const updateProfile = useCallback((role, profile) => {
    sessionStorage.setItem(`orvba_${role}_profile`, JSON.stringify(profile));
    if (localStorage.getItem(`orvba_remember_${role}_token`)) {
      localStorage.setItem(`orvba_remember_${role}_profile`, JSON.stringify(profile));
    }
    setSessions((prev) => ({
      ...prev,
      [role]: { ...prev[role], profile }
    }));
  }, []);

  const clearSession = useCallback(async (role) => {
    const refreshToken = sessionStorage.getItem(`orvba_${role}_refresh`);
    if (refreshToken) {
      fetch(`/api/v1/${role}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken })
      }).catch(() => {});
    }
    sessionStorage.removeItem(`orvba_${role}_token`);
    sessionStorage.removeItem(`orvba_${role}_refresh`);
    sessionStorage.removeItem(`orvba_${role}_profile`);
    localStorage.removeItem(`orvba_remember_${role}_token`);
    localStorage.removeItem(`orvba_remember_${role}_refresh`);
    localStorage.removeItem(`orvba_remember_${role}_profile`);
    setSessions((prev) => ({
      ...prev,
      [role]: { token: null, refreshToken: null, profile: null }
    }));
  }, []);

  const apiCall = useCallback(
    async (role, url, options = {}) => {
      const executeFetch = async (tokenOverride) => {
        const opts = { method: options.method || 'GET' };
        const headers = { ...(options.headers || {}) };
        if (options.body !== undefined) {
          if (options.body instanceof FormData) {
            opts.body = options.body;
          } else {
            headers['Content-Type'] = 'application/json';
            opts.body =
              typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
          }
        }
        const activeToken =
          tokenOverride !== undefined
            ? tokenOverride
            : role
            ? sessionStorage.getItem(`orvba_${role}_token`)
            : null;
        if (activeToken) {
          headers.Authorization = `Bearer ${activeToken}`;
        }
        opts.headers = headers;
        const response = await fetch(url, opts);
        let data = {};
        try {
          data = await response.json();
        } catch (e) {
          data = {};
        }
        return { response, data };
      };

      let { response, data } = await executeFetch();

      if (response.status === 401 && role) {
        const currentRefresh = sessionStorage.getItem(`orvba_${role}_refresh`);
        if (currentRefresh) {
          const refRes = await fetch(`/api/v1/${role}/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken: currentRefresh })
          });
          if (refRes.ok) {
            const refData = await refRes.json();
            const currentProfileRaw = sessionStorage.getItem(`orvba_${role}_profile`);
            const currentProfile = currentProfileRaw ? JSON.parse(currentProfileRaw) : null;
            const remembered = Boolean(localStorage.getItem(`orvba_remember_${role}_token`));
            saveSession(role, refData.token, refData.refreshToken, currentProfile, remembered);
            ({ response, data } = await executeFetch(refData.token));
          } else {
            await clearSession(role);
          }
        }
      }

      if (!response.ok) {
        const err = new Error(data.message || `Request failed (${response.status})`);
        err.status = response.status;
        err.data = data;
        throw err;
      }
      return data;
    },
    [saveSession, clearSession]
  );

  return (
    <RoleSessionContext.Provider
      value={{ sessions, saveSession, updateProfile, clearSession, apiCall }}
    >
      {children}
    </RoleSessionContext.Provider>
  );
}

export function useRoleSession(role) {
  const ctx = useContext(RoleSessionContext);
  if (!ctx) {
    throw new Error('useRoleSession must be used inside RoleSessionProvider');
  }
  const { sessions, saveSession: ctxSave, updateProfile: ctxUpdate, clearSession: ctxClear, apiCall: ctxApi } = ctx;

  const saveSession = useCallback(
    (token, refreshToken, profile, remember) => ctxSave(role, token, refreshToken, profile, remember),
    [role, ctxSave]
  );
  const updateProfile = useCallback((profile) => ctxUpdate(role, profile), [role, ctxUpdate]);
  const clearSession = useCallback(() => ctxClear(role), [role, ctxClear]);
  const apiCall = useCallback((url, options) => ctxApi(role, url, options), [role, ctxApi]);
  const session = sessions[role];

  return useMemo(
    () => ({
      session,
      saveSession,
      updateProfile,
      clearSession,
      apiCall
    }),
    [session, saveSession, updateProfile, clearSession, apiCall]
  );
}

export function createRoleSocket(token, handlers = {}) {
  if (!token) return null;
  const socket = io({
    auth: { token },
    transports: ['websocket', 'polling']
  });
  Object.entries(handlers).forEach(([eventName, cb]) => {
    socket.on(eventName, cb);
  });
  return socket;
}
