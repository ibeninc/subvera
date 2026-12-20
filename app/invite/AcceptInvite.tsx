"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AuthenticatorQr, codeInput, sixDigits, type AuthenticatorSetup } from "@/components/app/authenticator";
import { appButton } from "@/components/app/ui";
import { ApiError, api, setToken } from "@/lib/api";

const field =
  "mt-2 h-11 w-full rounded-[10px] bg-white px-3.5 text-[14.5px] shadow-[0_1px_2px_rgba(14,42,71,.05)] ring-1 ring-edge outline-none transition-shadow placeholder:text-fg-subtle hover:ring-navy/25 focus:ring-2 focus:ring-teal";

type Invite = AuthenticatorSetup & { name: string; email: string; organisation: string; expiresAt: string };

/**
 * The token travels in request bodies, never in an API URL, so server request logs can't capture it.
 * Lookup shows who the invite is for and the authenticator QR code; accept sets the password and, if the person
 * chose to set up an authenticator app, checks its code. The app is optional (GSC, Dec 2026).
 */
export function AcceptInvite() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [invite, setInvite] = useState<Invite | null>(null);
  const [problem, setProblem] = useState<string | null>(token ? null : "This invite link is incomplete. Open the link from your invite email again.");
  const [password, setPassword] = useState("");
  const [withApp, setWithApp] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    api<{ invite: Invite }>("/auth/invites/lookup", { method: "POST", json: { token } })
      .then((r) => setInvite(r.invite))
      .catch((e) => setProblem(e instanceof ApiError ? e.message : "The invite couldn’t be loaded. Try again."));
  }, [token]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 10) return setError("Use at least 10 characters for your password.");
    if (withApp && !sixDigits(code)) return setError("Enter the 6-digit code from your authenticator app.");
    setBusy(true);
    setError(null);
    try {
      const json = withApp ? { token, password, code: code.trim() } : { token, password };
      const r = await api<{ token: string }>("/auth/invites/accept", { method: "POST", json });
      setToken(r.token, true);
      router.push("/reviews");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  if (problem) {
    return (
      <div className="w-full max-w-[420px]">
        <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.025em]">This invite can’t be used</h1>
        <p className="mt-3 text-[15px] text-fg-muted">{problem}</p>
        <p className="mt-3 text-[15px] text-fg-muted">Ask your company admin to send a new invite, or sign in if you’ve already accepted.</p>
        <Link href="/sign-in" className={appButton("outline", "mt-6 h-10 px-4")}>
          Go to sign in
        </Link>
      </div>
    );
  }

  if (!invite) return <p className="text-[14px] text-fg-muted">Loading your invite</p>;

  return (
    <div className="w-full max-w-[440px]">
      <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.025em]">Join {invite.organisation} on Subvera</h1>
      <p className="mt-2 text-[15px] text-fg-muted">
        Hi {invite.name}. Set a password for <strong className="font-medium text-navy">{invite.email}</strong>.
      </p>

      <form onSubmit={submit} noValidate className="mt-8 flex flex-col gap-6">
        <label className="block">
          <span className="text-[14px] font-medium">Password</span>
          <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
          <span className="mt-1.5 block text-[13px] text-fg-subtle">At least 10 characters.</span>
        </label>

        <div className="rounded-[12px] px-4 py-3.5 ring-1 ring-edge">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={withApp}
              onChange={(e) => {
                setWithApp(e.target.checked);
                setError(null);
              }}
              className="mt-0.5 size-4 accent-navy"
            />
            <span>
              <span className="block text-[14px] font-medium">Set up an authenticator app (optional)</span>
              <span className="mt-0.5 block text-[13px] text-fg-muted">
                Adds a code from your phone each time you sign in, so your password alone can’t open your account. You can also do this later from your account page.
              </span>
            </span>
          </label>

          {withApp && (
            <div className="mt-4 flex flex-col gap-4 border-t border-hairline pt-4">
              <p className="text-[13px] text-fg-muted">Scan this with Google Authenticator, Microsoft Authenticator or similar.</p>
              <AuthenticatorQr setup={invite} />
              <label className="block">
                <span className="text-[14px] font-medium">6-digit code from the app</span>
                <input {...codeInput} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className={`${field} tracking-[0.3em]`} />
              </label>
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-[10px] bg-high-bg px-3.5 py-2.5 text-[13.5px] font-medium text-high-fg">
            {error}
          </p>
        )}

        <button type="submit" disabled={busy} className={appButton("primary", "h-11 px-4")}>
          Accept invite and sign in
        </button>
      </form>
    </div>
  );
}
