import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { Logo } from "../components/Logo";
import { StarRating } from "../components/StarRating";
import { GoogleIcon, ShieldIcon, BoltIcon } from "../components/Icons";

export function Landing() {
  const { signInWithGoogle, guestAccess } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState<"google" | "guest" | null>(null);

  const onGoogle = async () => {
    setLoading("google");
    await signInWithGoogle();
    navigate("/batches");
  };

  const onGuest = () => {
    setLoading("guest");
    guestAccess();
    navigate("/batches");
  };

  return (
    <div className="auth">
      {/* Brand / marketing panel */}
      <section className="auth__brand">
        <div className="auth__top">
          <Logo size={38} />
          <span className="auth__badge">
            <ShieldIcon /> Bharat's #1 Learning Platform
          </span>
        </div>

        <div className="auth__hero">
          <div className="auth__kicker">Live Batches • Notes • DPPs • Test Series</div>
          <h1 className="auth__title">
            Learning That's Smart, <em>Simple</em> &amp; 100% Free!
          </h1>
          <p className="auth__tag">“Padh Lo Chahe Kahin Se, Selection Hoga Yahin Se!”</p>

          <div className="auth__art">
            <span className="chip">⚡ JEE Main + Advanced</span>
            <span className="chip">🩺 NEET UG</span>
            <span className="chip">📘 Boards &amp; Foundation</span>
            <span className="chip">🎯 Daily DPPs</span>
          </div>
        </div>

        <div className="auth__stats">
          <div>
            <div className="stat__num">4.9/5</div>
            <div className="stat__label">
              <StarRating value={4.9} /> • 2k+ reviews
            </div>
          </div>
          <div>
            <div className="stat__num">2k+</div>
            <div className="stat__label">students already learning!</div>
          </div>
          <div>
            <div className="stat__num">100%</div>
            <div className="stat__label">free &amp; open access</div>
          </div>
        </div>
      </section>

      {/* Auth panel */}
      <section className="auth__panel">
        <div className="auth__card">
          <div className="auth__hello">Welcome to PW</div>
          <h1>Sign in to continue</h1>
          <p className="sub">
            Access all batches, DPPs &amp; lectures for <strong>FREE</strong>
          </p>

          <button
            className="btn btn-dark btn-block btn-lg"
            onClick={onGoogle}
            disabled={loading !== null}
          >
            <GoogleIcon /> {loading === "google" ? "Connecting…" : "Continue with Google"}
          </button>

          <div className="divider">or instant access</div>

          <button
            className="btn btn-primary btn-block btn-lg"
            onClick={onGuest}
            disabled={loading !== null}
          >
            <BoltIcon /> {loading === "guest" ? "Entering…" : "Guest Access (Bypass)"}
          </button>

          <p className="terms">
            By continuing, you agree to our <a href="#terms">Terms of Service</a>
          </p>
          <div className="help">
            <a href="#help">Need help signing in?</a>
          </div>
          <div className="foot">© 2026 EduVibe • All Rights Reserved</div>
        </div>
      </section>
    </div>
  );
}
