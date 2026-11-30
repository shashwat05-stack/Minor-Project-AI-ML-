import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { queryOptions } from "@tanstack/react-query";
import { readLocalValue, writeLocalValue } from "@/lib/localData";
import { PERSONAS } from "@/lib/demoData";

const AuthContext = createContext(null);

const STORAGE_KEY = "demo-user";

function loadUser() {
  try {
    return readLocalValue(STORAGE_KEY, null);
  } catch {
    return null;
  }
}

export const authQuery = queryOptions({
  queryKey: ["auth", "me"],
  queryFn: () => {
    const user = loadUser();
    return { user, error: null };
  },
  staleTime: 1000 * 60 * 5,
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(loadUser);

  useEffect(() => {
    if (user) {
      writeLocalValue(STORAGE_KEY, user);
    } else {
      try {
        window.localStorage.removeItem("kisan-sangwari:demo-user");
      } catch {
        // ignore
      }
    }
  }, [user]);

  const login = useCallback((email) => {
    const persona = PERSONAS[0];
    const demoUser = {
      id: persona.id,
      email,
      name: persona.name,
      hi: persona.hi,
    };
    setUser(demoUser);
    return demoUser;
  }, []);

  const logout = useCallback(() => {
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, isAuthenticated: Boolean(user) }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider.");
  }
  return context;
}
