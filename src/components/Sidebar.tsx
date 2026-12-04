import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

const ITEMS = [
  { icon: "🎓", label: "Study", to: "/batches" },
  { icon: "📚", label: "Batches", to: "/batches", active: true },
  { icon: "📖", label: "All Classes", to: "/batches" },
  { icon: "📝", label: "All Tests", to: "/batches" },
  { icon: "⚡", label: "Khazana", to: "/batches", badge: "HOT" },
  { icon: "👥", label: "Community", to: "/batches" },
  { icon: "✨", label: "Pi Pro", to: "/batches" },
];

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className={"sb-overlay" + (open ? " open" : "")}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <aside className="sb">
        <div className="sb-header">
          <div className="sb-user">
            <img src="/favicon.svg" alt="" className="sb-logo" />
            <div>
              <h4 className="sb-name">EDUVIBE ✔</h4>
              <span className="sb-goal">View profile</span>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close menu">
            ✕
          </button>
        </div>
        <nav className="sb-body">
          {ITEMS.map((it) => (
            <div
              key={it.label}
              className={"sb-item" + (it.active ? " active" : "")}
              onClick={() => {
                onClose();
                navigate(it.to);
              }}
            >
              <span className="sb-icon">{it.icon}</span>
              <span>{it.label}</span>
              {it.badge && <span className="sb-badge">{it.badge}</span>}
            </div>
          ))}
        </nav>
      </aside>
    </div>
  );
}
