import type { ReactNode } from "react";

export default function App({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-bg">
      <header className="bg-white border-b border-line py-3 px-5 flex items-center justify-between">
        <a href="/" className="font-bold text-brand-primary text-lg">Roof Estimator</a>
        <span className="text-xs text-muted">Powered by Solar API + AI pricing</span>
      </header>
      <main>{children}</main>
    </div>
  );
}
