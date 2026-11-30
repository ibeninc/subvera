"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { appButton } from "@/components/app/ui";
import { ApiError, api, setToken } from "@/lib/api";

const field =
  "h-11 w-full rounded-[10px] bg-white px-3.5 text-[14.5px] shadow-[0_1px_2px_rgba(14,42,71,.05)] ring-1 ring-edge outline-none transition-shadow placeholder:text-fg-subtle hover:ring-navy/25 focus:ring-2 focus:ring-teal aria-[invalid=true]:ring-high-fg/60";

type Errors = { email?: string; password?: string; code?: string; form?: string };

/**
 * The API answers a correct email and password with either the token (when the backend skips the
 * one-time code, in development mode) or `otpRequired`, and then we ask for the code.
 */
type LoginResponse = { token: string } | { otpRequired: true };

type Credentials = { email: string; password: string };

export function SignInForm() {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  // Set once the email and password are accepted; the code step sends them again with the code.
  const [credentials, setCredentials] = useState<Credentials | null>(null);

  async function login(json: Credentials & { code?: string }) {
    const response = await api<LoginResponse>("/auth/login", { method: "POST", json });
    if ("token" in response) {
      setToken(response.token, remember);
      router.push("/reviews");
      return true;
    }
    return false;
  }

  async function onPasswordSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const next: Errors = {};
    if (!email) next.email = "Enter your work email.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = "That doesn’t look like an email address. Check for typos.";
    if (!password) next.password = "Enter your password.";
    setErrors(next);
    const first = (["email", "password"] as const).find((k) => next[k]);
    if (first) {
      (form.elements.namedItem(first) as HTMLInputElement)?.focus();
      return;
    }

    setBusy(true);
    try {
      if (await login({ email, password })) return;
      setCredentials({ email, password });
      setBusy(false);
    } catch (err) {
      setBusy(false);
      setErrors({ form: err instanceof ApiError ? err.message : "Something went wrong. Try again." });
    }
  }

  async function onCodeSubmit(code: string) {
    if (busy || !credentials) return;
    if (!/^\d{6}$/.test(code)) {
      setErrors({ code: "Enter the 6-digit code from your authenticator app." });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      if (await login({ ...credentials, code })) return;
      // The API asked for the code again, so it didn't receive one. Treat it as a wrong code.
      setBusy(false);
      setErrors({ code: "The code is incorrect or has expired." });
    } catch (err) {
      setBusy(false);
      // A 401 here is about the code: the email and password were accepted a moment ago.
      if (err instanceof ApiError && err.status === 401) setErrors({ code: err.message });
      else setErrors({ form: err instanceof ApiError ? err.message : "Something went wrong. Try again." });
    }
  }

  if (credentials) {
    return (
      <CodeStep
        email={credentials.email}
        busy={busy}
        errors={errors}
        onClearError={() => setErrors({})}
        onSubmit={onCodeSubmit}
        onBack={() => {
          setCredentials(null);
          setErrors({});
        }}
      />
    );
  }

  return (
    <div className="w-full max-w-[380px]">
      <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.025em]">Welcome back</h1>
      <p className="mt-2 text-[15px] text-fg-muted">Sign in with your work account to get to your reviews.</p>

      <form onSubmit={onPasswordSubmit} noValidate className="mt-8 flex flex-col gap-5">
        {errors.form && <FormError message={errors.form} />}

        <div>
          <label htmlFor="email" className="text-[14px] font-medium">
            Work email
          </label>
          <input
            id="email"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            placeholder="name@company.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "email-error" : undefined}
            onChange={() => errors.email && setErrors((x) => ({ ...x, email: undefined }))}
            className={`mt-2 ${field}`}
          />
          {errors.email && (
            <p id="email-error" className="mt-1.5 text-[13px] text-high-fg">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="password" className="text-[14px] font-medium">
              Password
            </label>
            <Link href="#" className="text-[13px] text-fg-muted underline-offset-4 hover:text-navy hover:underline">
              Forgot it?
            </Link>
          </div>
          <div className="relative mt-2">
            <input
              id="password"
              type={show ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "password-error" : undefined}
              onChange={() => errors.password && setErrors((x) => ({ ...x, password: undefined }))}
              className={`${field} pr-11`}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? "Hide password" : "Show password"}
              aria-pressed={show}
              className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-[7px] text-fg-subtle transition-colors hover:bg-mist hover:text-navy"
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {errors.password && (
            <p id="password-error" className="mt-1.5 text-[13px] text-high-fg">
              {errors.password}
            </p>
          )}
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 text-[14px] text-fg-muted select-none">
          <input type="checkbox" name="remember" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="peer sr-only" />
          <span
            aria-hidden
            className={`flex size-4 items-center justify-center rounded-[5px] transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-teal ${
              remember ? "bg-navy text-white" : "bg-white ring-1 ring-navy/25"
            }`}
          >
            {remember && <Check size={11} strokeWidth={3} />}
          </span>
          Keep me signed in on this device
        </label>

        <button type="submit" aria-busy={busy} className={appButton("primary", "mt-1 h-11 w-full rounded-[10px] text-[14.5px]")}>
          {busy && <LoaderCircle size={16} className="animate-spin" aria-hidden />}
          {busy ? "Checking" : "Continue"}
        </button>
      </form>

      <p className="mt-8 text-[13.5px] text-fg-muted">
        New to Subvera? Ask your company admin to invite you.
      </p>
    </div>
  );
}

function CodeStep({
  email,
  busy,
  errors,
  onClearError,
  onSubmit,
  onBack,
}: {
  email: string;
  busy: boolean;
  errors: Errors;
  onClearError: () => void;
  onSubmit: (code: string) => void;
  onBack: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);

  // Focus the code field when this step appears, and again after a wrong code.
  useEffect(() => {
    if (!busy) input.current?.focus();
  }, [busy, errors.code]);

  return (
    <div className="w-full max-w-[380px]">
      <button
        type="button"
        onClick={onBack}
        className="-ml-1 inline-flex items-center gap-1.5 rounded-[7px] px-1 py-0.5 text-[13.5px] text-fg-muted transition-colors hover:text-navy"
      >
        <ArrowLeft size={15} aria-hidden />
        Use a different account
      </button>

      <h1 className="mt-5 text-[28px] leading-tight font-semibold tracking-[-0.025em]">Enter your code</h1>
      <p className="mt-2 text-[15px] text-fg-muted">
        Open your authenticator app and enter the 6-digit code for <span className="font-medium text-fg">{email}</span>.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(String(new FormData(e.currentTarget).get("code") ?? "").replace(/\s/g, ""));
        }}
        noValidate
        className="mt-8 flex flex-col gap-5"
      >
        {errors.form && <FormError message={errors.form} />}

        <div>
          <label htmlFor="code" className="text-[14px] font-medium">
            Authentication code
          </label>
          <input
            ref={input}
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            placeholder="123456"
            aria-invalid={Boolean(errors.code)}
            aria-describedby={errors.code ? "code-error" : undefined}
            onChange={() => (errors.code || errors.form) && onClearError()}
            className={`mt-2 font-mono tracking-[0.2em] ${field}`}
          />
          {errors.code && (
            <p id="code-error" role="alert" className="mt-1.5 text-[13px] text-high-fg">
              {errors.code}
            </p>
          )}
        </div>

        <button type="submit" aria-busy={busy} className={appButton("primary", "mt-1 h-11 w-full rounded-[10px] text-[14.5px]")}>
          {busy && <LoaderCircle size={16} className="animate-spin" aria-hidden />}
          {busy ? "Signing in" : "Sign in"}
        </button>
      </form>
    </div>
  );
}

function FormError({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-[10px] bg-high-fg/[0.07] px-3.5 py-2.5 text-[13.5px] text-high-fg">
      {message}
    </p>
  );
}
