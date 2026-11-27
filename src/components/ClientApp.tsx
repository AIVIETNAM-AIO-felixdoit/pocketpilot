"use client";

import dynamic from "next/dynamic";

// All data lives in localStorage, so the app renders client-side only (no hydration mismatch, no flash of wrong data).
const App = dynamic(
  async () => {
    const [{ AppShell }, { StoreProvider }] = await Promise.all([import("./AppShell"), import("@/lib/store")]);
    return function Root() {
      return (
        <StoreProvider>
          <AppShell />
        </StoreProvider>
      );
    };
  },
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-dvh items-center justify-center">
        <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" aria-label="Loading" />
      </div>
    ),
  },
);

export function ClientApp() {
  return <App />;
}
