import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { TbEye, TbEyeOff, TbAlertSquare } from "react-icons/tb";

import api from "../../services/api";
import { useAuth } from "../../context/AuthContext";

function LoginForm() {
  const navigate = useNavigate();
  const auth = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");

    try {
      setLoading(true);

      const res = await api.post("/auth/login", {
        email,
        password,
      });

      if (auth?.login) {
        auth.login(res.data.user, res.data.token);
      } else {
        localStorage.setItem("token", res.data.token);
        localStorage.setItem("user", JSON.stringify(res.data.user));
      }

      navigate("/dashboard");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Authentication failed. Verify your credentials and try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="w-full max-w-[380px]">
      <div className="mb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
          Operational Access
        </p>
        <h2 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] mt-1">
          Sign in to console
        </h2>
        <p className="text-[13px] text-[var(--text-secondary)] mt-1">
          Enter your institutional credentials to access the ledger.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-[4px] border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-3 py-2.5 text-[13px] text-[#B91C1C] dark:text-[#F87171]"
        >
          <TbAlertSquare
            size={16}
            strokeWidth={1.6}
            className="mt-0.5 shrink-0"
          />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Email Address
          </label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            placeholder="operator@librarium.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-10 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors"
          />
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none pl-3 pr-10 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-[4px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {showPassword ? (
                <TbEyeOff size={16} strokeWidth={1.6} />
              ) : (
                <TbEye size={16} strokeWidth={1.6} />
              )}
            </button>
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="mt-6 h-10 w-full rounded-[4px] bg-[#1D4ED8] dark:bg-[#2563EB] hover:bg-[#1E40AF] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors disabled:opacity-60 cursor-pointer"
      >
        {loading ? "Authenticating..." : "Sign In"}
      </button>

      <div className="mt-6 pt-4 border-t border-[var(--border-hairline)]">
        <p className="text-[12px] leading-relaxed text-[var(--text-muted)]">
          Authorized institutional personnel and registered patrons only.
          Authentication activity is recorded in the system ledger.
        </p>
      </div>
    </form>
  );
}

export default LoginForm;
