import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { Logo } from "./Logo";

export function Navbar() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="nav">
      <div className="wrap nav__row">
        <Link to="/batches" aria-label="EduVibe home">
          <Logo size={34} />
        </Link>
        <nav className="nav__links">
          <NavLink to="/batches" className={({ isActive }) => "nav__link" + (isActive ? " active" : "")}>
            Batches
          </NavLink>
          <NavLink to="/batches?tab=JEE" className="nav__link">
            JEE
          </NavLink>
          <NavLink to="/batches?tab=NEET" className="nav__link">
            NEET
          </NavLink>
          <span className="nav__link" style={{ cursor: "default" }}>
            DPPs
          </span>
          <span className="nav__link" style={{ cursor: "default" }}>
            Test Series
          </span>
        </nav>
        <span className="nav__spacer" />
        {user ? (
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div className="avatar" title={user.name}>
              {user.name.charAt(0).toUpperCase()}
            </div>
            <button
              className="btn btn-ghost"
              onClick={() => {
                signOut();
                navigate("/");
              }}
            >
              Sign out
            </button>
          </div>
        ) : (
          <Link to="/" className="btn btn-primary">
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
