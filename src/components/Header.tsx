import { Link } from "react-router-dom";

interface HeaderProps {
  onMenu: () => void;
  dark: boolean;
  onToggleDark: () => void;
}

export function Header({ onMenu, dark, onToggleDark }: HeaderProps) {
  return (
    <header className="top-header">
      <div className="header-container">
        <div className="header-left">
          <button className="icon-btn" onClick={onMenu} aria-label="Open menu">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          <Link to="/batches" className="pw-brand-badge">
            <img src="/favicon.svg" alt="EduVibe" />
            <span>EDUVIBE</span>
          </Link>
        </div>
        <div className="header-right">
          <button className="icon-btn" onClick={onToggleDark} aria-label="Toggle theme" title="Toggle dark mode">
            {dark ? "☀️" : "🌙"}
          </button>
        </div>
      </div>
    </header>
  );
}
