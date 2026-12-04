interface LogoProps {
  size?: number;
  withWordmark?: boolean;
  mono?: boolean; // dark text variant for light backgrounds
}

export function Logo({ size = 36, withWordmark = true, mono = false }: LogoProps) {
  const text = mono ? "#14110a" : "#f6f6f8";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden
      >
        <rect width="48" height="48" rx="13" fill="url(#lg)" />
        <path
          d="M24 11l11 5.5-11 5.5L13 16.5 24 11z"
          fill="#14110a"
        />
        <path d="M18.5 20v5.2c0 2 2.5 3.6 5.5 3.6s5.5-1.6 5.5-3.6V20l-5.5 2.7L18.5 20z" fill="#14110a" opacity="0.85" />
        <path d="M36 18.2v5.6c0 2.6-3 4.7-6.6 5.3" stroke="#14110a" strokeWidth="2.4" strokeLinecap="round" />
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="48" y2="48">
            <stop stopColor="#ffd02f" />
            <stop offset="1" stopColor="#f5b800" />
          </linearGradient>
        </defs>
      </svg>
      {withWordmark && (
        <span style={{ fontWeight: 800, fontSize: size * 0.5, letterSpacing: "-0.02em", color: text }}>
          Edu<span style={{ color: mono ? "#14110a" : "#ffd02f" }}>Vibe</span>
        </span>
      )}
    </span>
  );
}
