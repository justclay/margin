"use client";

import { useActionState } from "react";
import Script from "next/script";
import { signInAction, type SignInState } from "@/app/(auth)/actions";

const initial: SignInState = { error: "" };

export function SignInForm({ from, siteKey }: { from: string; siteKey: string }) {
  const [state, action, pending] = useActionState(signInAction, initial);
  return (
    <form action={action}>
      <input type="hidden" name="from" value={from} />
      {state.error ? (
        <p className="banner" role="alert">
          {state.error}
        </p>
      ) : null}
      <label className="field">
        <span>Email</span>
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label className="field">
        <span>Password</span>
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {siteKey ? (
        <>
          <Script
            src="https://challenges.cloudflare.com/turnstile/v0/api.js"
            async
            defer
          />
          <div
            className="cf-turnstile"
            data-sitekey={siteKey}
            data-theme="auto"
            style={{ marginBottom: "0.9rem" }}
          />
        </>
      ) : null}
      <button className="btn" type="submit" disabled={pending}>
        {pending ? "Checking…" : "Come in"}
      </button>
    </form>
  );
}
