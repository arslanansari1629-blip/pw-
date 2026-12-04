import { Link } from "react-router-dom";
import { Logo } from "../components/Logo";

export function NotFound() {
  return (
    <div className="wrap" style={{ minHeight: "70vh", display: "grid", placeItems: "center", textAlign: "center" }}>
      <div>
        <Logo size={48} />
        <h1 style={{ fontSize: 42, margin: "20px 0 8px" }}>404</h1>
        <p style={{ color: "var(--muted)" }}>This page took a study break. Let's get you back on track.</p>
        <Link to="/" className="btn btn-primary" style={{ marginTop: 16 }}>
          Go to sign in
        </Link>
      </div>
    </div>
  );
}
