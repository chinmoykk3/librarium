import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  TbAlertSquare,
  TbArrowLeft,
  TbExternalLink,
  TbEye,
  TbEyeOff,
  TbKey,
  TbShieldLock,
} from "react-icons/tb";

import { v1Api, unwrapData, extractErrorMessage } from "../../api/axios";
import { getPublicSsoProviders } from "../../services/phase4Service";
import { useAuth } from "../../context/AuthContext";

function LoginForm() {
  const navigate = useNavigate();
  const auth = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [ssoProviders, setSsoProviders] = useState([]);
  const [ssoLoadingCode, setSsoLoadingCode] = useState(null);
  const [ssoAuthorizeInfo, setSsoAuthorizeInfo] = useState(null);

  useEffect(() => {
    let active = true;

    getPublicSsoProviders()
      .catch(() => [])
      .then((providers) => {
        if (!active) return;
        const list = Array.isArray(providers)
          ? providers
          : Array.isArray(providers?.providers)
          ? providers.providers
          : [];
        setSsoProviders(list.filter((p) => p && p.is_active !== false));
      });

    return () => {
      active = false;
    };
  }, []);

  const handleBackToPassword = () => {
    setMfaRequired(false);
    setTotpCode("");
    setError("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");

    if (mfaRequired && !totpCode.trim()) {
      setError("Enter a 6-digit authenticator code or backup code.");
      return;
    }

    try {
      setLoading(true);

      const payload = mfaRequired
        ? {
            email,
            password,
            totp_code: totpCode.trim(),
          }
        : {
            email,
            password,
          };

      const data = unwrapData(await v1Api.post("/auth/login", payload));
      const token = data?.token || data?.accessToken;

      if (!token || !data?.user) {
        setError("Authentication response is incomplete. Please try again.");
        return;
      }

      if (auth?.login) {
        auth.login(data.user, token);
      } else {
        localStorage.setItem("token", token);
        localStorage.setItem("user", JSON.stringify(data.user));
      }

      navigate("/dashboard");
    } catch (err) {
      const status = err?.response?.status;
      const errData = err?.response?.data;
      const errCode = errData?.error?.code || errData?.code;

      if (status === 401 && errCode === "MFA_REQUIRED") {
        setMfaRequired(true);
        setTotpCode("");
        setError("");
        return;
      }

      setError(
        extractErrorMessage(
          err,
          "Authentication failed. Verify your credentials and try again."
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSsoAuthorize = async (provider) => {
    setError("");
    setSsoAuthorizeInfo(null);

    try {
      setSsoLoadingCode(provider.code);
      const data = unwrapData(
        await v1Api.get(
          `/auth/sso/${encodeURIComponent(provider.code)}/authorize`
        )
      );

      if (!data?.authorize_url) {
        setError("SSO provider did not return an authorization URL.");
        return;
      }

      setSsoAuthorizeInfo({
        provider: data.provider || provider,
        authorize_url: data.authorize_url,
        state: data.state || "",
      });

      if (typeof window !== "undefined") {
        window.open(data.authorize_url, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      setError(
        extractErrorMessage(
          err,
          `Unable to start Campus SSO with ${provider.name || provider.code}.`
        )
      );
    } finally {
      setSsoLoadingCode(null);
    }
  };

  return (
    <div className="w-full max-w-[380px]">
      <form onSubmit={submit}>
        <div className="mb-6">
          <p className="font-mono text-[12px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)]">
            {mfaRequired ? "Two-Factor Verification" : "Operational Access"}
          </p>
          <h2 className="font-head text-[26px] leading-[32px] font-bold tracking-[-0.02em] text-[var(--text-primary)] mt-1.5">
            {mfaRequired ? "2FA / TOTP Verification" : "Sign in to console"}
          </h2>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            {mfaRequired
              ? "Enter the 6-digit code from your authenticator app or a single-use backup code."
              : "Enter your institutional credentials to access the ledger."}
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

        {!mfaRequired ? (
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
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <TbShieldLock
                  size={16}
                  strokeWidth={1.6}
                  className="text-[#2563EB] shrink-0"
                />
                <span className="text-[12px] text-[var(--text-secondary)] truncate">
                  {email}
                </span>
              </div>
              <button
                type="button"
                onClick={handleBackToPassword}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2563EB] hover:underline shrink-0 cursor-pointer"
              >
                <TbArrowLeft size={14} strokeWidth={1.6} />
                <span>Back to password</span>
              </button>
            </div>

            <div>
              <label
                htmlFor="login-totp"
                className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Authenticator or Backup Code
              </label>
              <div className="relative">
                <TbKey
                  size={16}
                  strokeWidth={1.6}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                />
                <input
                  id="login-totp"
                  type="text"
                  required
                  autoFocus
                  autoComplete="one-time-code"
                  placeholder="123456 or ABCD-EF12"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  className="h-10 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none pl-9 pr-3 font-mono text-[14px] tracking-[0.08em] tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-muted)] placeholder:tracking-normal transition-colors"
                />
              </div>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-6 h-10 w-full rounded-[12px] bg-[#171918] hover:bg-[#2A2D2B] text-[#F7F7F3] dark:bg-[#F7F7F3] dark:hover:bg-[#E5E2D9] dark:text-[#171918] text-[13px] font-semibold transition-colors disabled:opacity-60 cursor-pointer"
        >
          {loading
            ? "Authenticating..."
            : mfaRequired
            ? "Verify & Sign In"
            : "Sign In"}
        </button>
      </form>

      {ssoProviders.length > 0 && (
        <div className="mt-6 pt-5 border-t border-[var(--border-hairline)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Campus SSO
            </span>
            <span className="rounded-[2px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
              OIDC
            </span>
          </div>

          <div className="space-y-2">
            {ssoProviders.map((provider) => {
              const isBusy = ssoLoadingCode === provider.code;
              return (
                <button
                  key={provider.id ?? provider.code}
                  type="button"
                  disabled={Boolean(ssoLoadingCode)}
                  onClick={() => handleSsoAuthorize(provider)}
                  className="h-9 w-full px-3 rounded-[4px] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] border border-[var(--border-strong)] text-[13px] font-medium text-[var(--text-primary)] flex items-center justify-between gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <TbShieldLock
                      size={16}
                      strokeWidth={1.6}
                      className="text-[var(--text-secondary)] shrink-0"
                    />
                    <span className="truncate">
                      {isBusy
                        ? `Connecting ${provider.name || provider.code}...`
                        : `Continue with ${provider.name || provider.code}`}
                    </span>
                  </span>
                  <span className="rounded-[2px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--text-muted)] shrink-0">
                    {provider.code}
                  </span>
                </button>
              );
            })}
          </div>

          {ssoAuthorizeInfo && (
            <div className="mt-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-[var(--text-primary)]">
                  SSO Authorize Ready:{" "}
                  {ssoAuthorizeInfo.provider?.name ||
                    ssoAuthorizeInfo.provider?.code}
                </p>
                <button
                  type="button"
                  onClick={() => setSsoAuthorizeInfo(null)}
                  className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <p className="font-mono text-[11px] text-[var(--text-secondary)] break-all line-clamp-2">
                {ssoAuthorizeInfo.authorize_url}
              </p>
              <a
                href={ssoAuthorizeInfo.authorize_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#2563EB] hover:underline"
              >
                <span>Open Identity Provider</span>
                <TbExternalLink size={14} strokeWidth={1.6} />
              </a>
            </div>
          )}
        </div>
      )}

      <div className="mt-6 pt-4 border-t border-[var(--border-hairline)]">
        <p className="text-[12px] leading-relaxed text-[var(--text-muted)]">
          Authorized institutional personnel and registered patrons only.
          Authentication activity is recorded in the system ledger.
        </p>
      </div>
    </div>
  );
}

export default LoginForm;
