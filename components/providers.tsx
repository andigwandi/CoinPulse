"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

interface Prefs {
  ready: boolean;
  demo: boolean;
  setDemo: (v: boolean) => void;
  hide: boolean;
  setHide: (v: boolean) => void;
}

const PrefsCtx = createContext<Prefs | null>(null);
export const usePrefs = () => {
  const c = useContext(PrefsCtx);
  if (!c) throw new Error("usePrefs outside Providers");
  return c;
};

export function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 2_000, refetchOnWindowFocus: false } } }));
  const [ready, setReady] = useState(false);
  const [demo, setDemoState] = useState(true);
  const [hide, setHideState] = useState(false);

  useEffect(() => {
    // localStorage is only available after hydration
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDemoState(localStorage.getItem("cm.demo") !== "0");
    setHideState(localStorage.getItem("cm.hide") === "1");
    setReady(true);
  }, []);

  const setDemo = useCallback((v: boolean) => {
    localStorage.setItem("cm.demo", v ? "1" : "0");
    setDemoState(v);
  }, []);
  const setHide = useCallback((v: boolean) => {
    localStorage.setItem("cm.hide", v ? "1" : "0");
    setHideState(v);
  }, []);

  return (
    <QueryClientProvider client={qc}>
      <PrefsCtx.Provider value={{ ready, demo, setDemo, hide, setHide }}>{children}</PrefsCtx.Provider>
    </QueryClientProvider>
  );
}
