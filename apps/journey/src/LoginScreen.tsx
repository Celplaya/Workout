import { useState } from "react";

export default function LoginScreen({
  onLogin,
}: {
  onLogin: (email: string, password: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setLoading(true);
    setError(null);
    try {
      await onLogin(email.trim(), password);
    } catch {
      setError("Could not sign in. Check your email and password and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="h-full flex items-center justify-center"
      style={{ backgroundColor: "var(--background)" }}
    >
      <div
        className="paper-texture rounded-3xl shadow-2xl w-full max-w-sm mx-4 p-8"
        style={{ backgroundColor: "var(--card)", border: "1px solid var(--border)" }}
      >
        <div className="flex flex-col items-center gap-3 mb-6">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="w-10 h-10" />
          <div className="text-center">
            <h1 className="font-display text-xl font-semibold" style={{ color: "var(--foreground)" }}>
              My Journal
            </h1>
            <p className="text-sm mt-1" style={{ color: "var(--muted-foreground)" }}>
              Sign in to continue your journey
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: "var(--muted-foreground)" }}>
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
              className="w-full rounded-xl px-4 py-2.5 text-sm border"
              style={{
                backgroundColor: "var(--background)",
                borderColor: "var(--border)",
                color: "var(--foreground)",
                outline: "none",
                fontFamily: "'Work Sans', sans-serif",
              }}
            />
          </div>

          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: "var(--muted-foreground)" }}>
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
              className="w-full rounded-xl px-4 py-2.5 text-sm border"
              style={{
                backgroundColor: "var(--background)",
                borderColor: "var(--border)",
                color: "var(--foreground)",
                outline: "none",
                fontFamily: "'Work Sans', sans-serif",
              }}
            />
          </div>

          {error && (
            <p className="text-xs" style={{ color: "#c84a4a" }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-2 px-6 py-2.5 rounded-full text-sm font-semibold transition-all"
            style={{
              backgroundColor: "var(--primary)",
              color: "var(--primary-foreground)",
              opacity: loading ? 0.7 : 1,
            }}
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
