
"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setError("");

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (!error) {
        router.replace("/");
        return;
      }
      setError(error.message);
    } catch {
      setError("Sign-in is unavailable. Check your connection and try again.");
    }
    submitting.current = false;
    setLoading(false);
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="w-full max-w-md app-card p-8 shadow-2xl">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-blue-700 text-2xl font-bold text-white">
            G
          </div>
          <h1 className="text-3xl font-bold text-foreground">GRIDLINE</h1>
          <p className="mt-2 text-sm text-slate-600">
            Business Management System
          </p>
        </div>

        <h2 className="mb-2 text-xl font-semibold text-foreground">Welcome Back</h2>
        <p className="mb-6 text-sm text-slate-600">
          Sign in to access your workspace.
        </p>

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm text-slate-700">Email Address</label>
            <input
              id="email" autoComplete="username"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="app-control px-4 py-3"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-sm text-slate-700">Password</label>
            <input
              id="password" autoComplete="current-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="app-control px-4 py-3"
            />
          </div>

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="app-button app-button-primary w-full"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <p className="mt-8 text-center text-xs text-slate-500">
          GRIDLINE Business Management System © 2026
        </p>
      </div>
    </main>
  );
}
