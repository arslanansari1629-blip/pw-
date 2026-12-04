import { useEffect, useState, type ReactNode } from "react";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";

export function DashboardLayout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem("eduvibe_dark") === "1";
    } catch {
      /* ignore */
    }
    setDark(saved);
    document.body.classList.toggle("dark-mode", saved);
  }, []);

  const toggleDark = () => {
    const next = !dark;
    setDark(next);
    document.body.classList.toggle("dark-mode", next);
    try {
      localStorage.setItem("eduvibe_dark", next ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="app-shell">
      <Header onMenu={() => setOpen(true)} dark={dark} onToggleDark={toggleDark} />
      <Sidebar open={open} onClose={() => setOpen(false)} />
      {children}
    </div>
  );
}
