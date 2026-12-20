"use client";

import { useState, type FormEvent } from "react";
import { useApp } from "@/components/app/AppContext";
import { AuthenticatorQr, codeInput, sixDigits, type AuthenticatorSetup } from "@/components/app/authenticator";
import { PageHeader, appButton, surface } from "@/components/app/ui";
import { ApiError, api } from "@/lib/api";

/*
 * The signed-in person's own account. For now, the authenticator app: optional (GSC, Dec 2026), so it can be
 * turned on here after skipping it on the invite page, or off again with a current code.
 */

const field =
  "mt-2 h-10 w-full max-w-[220px] rounded-[9px] bg-white px-3 text-[14px] tracking-[0.3em] shadow-[0_1px_2px_rgba(14,42,71,.05)] ring-1 ring-edge outline-none transition-shadow hover:ring-navy/25 focus:ring-2 focus:ring-teal";

export function AccountPage() {
  const { me, organisation, refresh, toast } = useApp();
  const on = Boolean(me.otpEnabled);
  const [setup, setSetup] = useState<AuthenticatorSetup | null>(null);
  const [turningOff, setTurningOff] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setSetup(null);
    setTurningOff(false);
    setCode("");
    setError(null);
  }

  async function startSetup() {
    setBusy(true);
    setError(null);
    try {
      setSetup((await api<{ setup: AuthenticatorSetup }>("/auth/authenticator/setup", { method: "POST" })).setup);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
    }
    setBusy(false);
  }

  async function confirm(e: FormEvent) {
    e.preventDefault();
    if (!sixDigits(code)) return setError("Enter the 6-digit code from your authenticator app.");
    setBusy(true);
    setError(null);
    try {
      await api(`/auth/authenticator/${on ? "disable" : "enable"}`, { method: "POST", json: { code: code.trim() } });
      await refresh();
      toast(on ? "Authenticator app turned off" : "Authenticator app turned on");
      reset();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    }
    setBusy(false);
  }

  const codeForm = (label: string, action: string) => (
    <form onSubmit={confirm} noValidate className="flex flex-col gap-4">
      <label className="block">
        <span className="block text-[14px] font-medium">{label}</span>
        <input {...codeInput} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className={field} />
      </label>
      {error && (
        <p role="alert" className="rounded-[10px] bg-high-bg px-3.5 py-2.5 text-[13.5px] font-medium text-high-fg">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={appButton("primary", "h-9 px-3.5")}>
          {action}
        </button>
        <button type="button" onClick={reset} className={appButton("outline", "h-9 px-3.5")}>
          Cancel
        </button>
      </div>
    </form>
  );

  return (
    <>
      <PageHeader title="Your account" />
      <div className="flex max-w-[1000px] flex-col gap-5 p-6 max-md:p-4">
        <section className={`${surface} px-6 py-5 max-md:px-4`}>
          <p className="text-[15px] font-semibold">{me.name}</p>
          <p className="mt-0.5 text-[13.5px] text-fg-muted">
            {me.email} · {me.jobTitle} at {organisation}
          </p>
        </section>

        <section className={surface}>
          <div className="flex items-start justify-between gap-4 border-b border-hairline px-6 py-4 max-md:px-4">
            <div>
              <h3 className="font-sans text-[15px] font-semibold tracking-normal">Authenticator app</h3>
              <p className="mt-0.5 text-[13px] text-fg-muted">
                {on
                  ? "On. Signing in asks for your password and a 6-digit code from the app."
                  : "Off. Signing in asks for your password only. Turn it on so your password alone can’t open your account."}
              </p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-medium ${on ? "bg-teal/10 text-teal" : "bg-navy/[0.06] text-fg-muted"}`}>
              {on ? "On" : "Off"}
            </span>
          </div>
          <div className="px-6 py-5 max-md:px-4">
            {on ? (
              turningOff ? (
                codeForm("Enter a current code from the app to turn it off", "Turn off")
              ) : (
                <button type="button" onClick={() => setTurningOff(true)} className={appButton("outline", "h-9 px-3.5")}>
                  Turn off
                </button>
              )
            ) : setup ? (
              <div className="flex flex-col gap-5">
                <p className="text-[13px] text-fg-muted">Scan this with Google Authenticator, Microsoft Authenticator or similar, then enter the code it shows.</p>
                <AuthenticatorQr setup={setup} />
                {codeForm("6-digit code from the app", "Turn on")}
              </div>
            ) : (
              <>
                <button type="button" onClick={startSetup} disabled={busy} className={appButton("primary", "h-9 px-3.5")}>
                  Set up an authenticator app
                </button>
                {error && (
                  <p role="alert" className="mt-4 rounded-[10px] bg-high-bg px-3.5 py-2.5 text-[13.5px] font-medium text-high-fg">
                    {error}
                  </p>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
