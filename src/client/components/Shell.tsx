import { useCallback, useEffect, useState, type ReactNode } from "react";
import { RulesButton } from "./Rules.tsx";

/** Message bref qui disparaît seul. */
export function useToast() {
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const notify = useCallback((text: string) => setToast({ text, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);
  const clear = useCallback(() => setToast(null), []);
  return { toast, notify, clear };
}

interface ShellProps {
  title: string;
  toast: { text: string; id: number } | null;
  onLeave: () => void;
  children: ReactNode;
}

/** Cadre commun aux parties à distance et contre l'ordinateur. */
export function Shell({ title, toast, onLeave, children }: ShellProps) {
  return (
    <div className="room">
      <header className="topbar">
        <button className="link" onClick={onLeave}>Accueil</button>
        <span className="topbar-code">{title}</span>
        <RulesButton className="link" />
      </header>
      {children}
      <div className="toast-zone" role="alert">{toast && <p key={toast.id} className="toast">{toast.text}</p>}</div>
    </div>
  );
}
