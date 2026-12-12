import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { auth, tokenStore } from "@/lib/api";
import { pendingInvite } from "@/lib/invite";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { useStore } from "@/store";

function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-full items-center justify-center bg-[radial-gradient(ellipse_at_top,_#2b2552_0%,_#12131a_60%)] p-4">
      <div className="w-full max-w-md rounded-2xl bg-sidebar/95 p-8 shadow-2xl shadow-black/50 ring-1 ring-white/5">
        <div className="mb-6 text-center">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="mx-auto mb-4 h-12 w-12" />
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

function useFinish() {
  const navigate = useNavigate();
  const start = useStore((s) => s.start);
  return (token: string) => {
    tokenStore.set(token);
    start(token);
    // Came here from an invite link: go back and accept it.
    const invite = pendingInvite.get();
    navigate(invite ? `/invite/${invite}` : "/channels/@me", { replace: true });
  };
}

/** Signed-in users who land on /login (e.g. via an old bookmark) go straight to the app. */
function useAlreadySignedIn() {
  return !!tokenStore.get();
}

export function LoginPage() {
  const signedIn = useAlreadySignedIn();
  const finish = useFinish();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = ticket ? await auth.totp(code, ticket) : await auth.login(login, password);
      if (res.token) finish(res.token);
      else if (res.mfa && res.ticket) setTicket(res.ticket);
      else setError("This account needs a sign-in method this client doesn't support yet.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (signedIn) return <Navigate to={pendingInvite.get() ? `/invite/${pendingInvite.get()}` : "/channels/@me"} replace />;

  return (
    <Shell title="Welcome back!" subtitle="Sign in to your Spacebar account">
      <form onSubmit={submit} className="space-y-4">
        {ticket ? (
          <div className="space-y-2">
            <Label htmlFor="code">Authenticator code</Label>
            <Input id="code" inputMode="numeric" autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <Label htmlFor="login">Email</Label>
              <Input id="login" autoComplete="username" autoFocus value={login} onChange={(e) => setLogin(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
          </>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button className="w-full" disabled={busy}>
          {busy ? "Signing in…" : ticket ? "Verify" : "Sign in"}
        </Button>
        <p className="flex justify-between text-sm text-muted">
          <Link to="/forgot-password" className="text-accent hover:underline">
            Forgot password?
          </Link>
          <span>
            Need an account?{" "}
            <Link to="/register" className="text-accent hover:underline">
              Register
            </Link>
          </span>
        </p>
      </form>
    </Shell>
  );
}

export function ForgotPasswordPage() {
  const [login, setLogin] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await auth.forgot(login);
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="Reset your password" subtitle="We'll email you a reset link">
      {sent ? (
        <div className="space-y-4 text-center">
          <p className="text-sm text-muted">
            If that account exists, a password reset link has been sent to it.
          </p>
          <Link to="/login" className="text-sm text-accent hover:underline">
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="login">Email</Label>
            <Input
              id="login"
              type="email"
              autoComplete="username"
              autoFocus
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              required
            />
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button className="w-full" disabled={busy}>
            {busy ? "Sending…" : "Send reset link"}
          </Button>
          <p className="text-sm text-muted">
            <Link to="/login" className="text-accent hover:underline">
              Back to sign in
            </Link>
          </p>
        </form>
      )}
    </Shell>
  );
}

export function ResetPasswordPage() {
  const finish = useFinish();
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!token)
    return (
      <Shell title="Reset your password" subtitle="This link is missing its reset token">
        <p className="text-sm text-muted">
          Open a reset link from your email, or{" "}
          <Link to="/forgot-password" className="text-accent hover:underline">
            request a new one
          </Link>
          .
        </p>
      </Shell>
    );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      const res = await auth.reset(password, token);
      if (res.token) finish(res.token);
      else setError("Password reset, but no session was returned. Try signing in.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="Choose a new password" subtitle="You'll be signed in once it's set">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">Confirm new password</Label>
          <Input
            id="confirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button className="w-full" disabled={busy}>
          {busy ? "Saving…" : "Reset password"}
        </Button>
      </form>
    </Shell>
  );
}

export function RegisterPage() {
  const finish = useFinish();
  const [form, setForm] = useState({ email: "", username: "", password: "", date_of_birth: "2000-01-01" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const update = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await auth.register(form);
      if (res.token) finish(res.token);
      else setError("Registered, but the server didn't return a session. Try signing in.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="Create an account" subtitle="Join this Spacebar instance">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" value={form.email} onChange={update("email")} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="username">Username</Label>
          <Input id="username" value={form.username} onChange={update("username")} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="new-password" value={form.password} onChange={update("password")} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="dob">Date of birth</Label>
          <Input id="dob" type="date" value={form.date_of_birth} onChange={update("date_of_birth")} required />
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button className="w-full" disabled={busy}>
          {busy ? "Creating…" : "Continue"}
        </Button>
        <p className="text-sm text-muted">
          <Link to="/login" className="text-accent hover:underline">
            Already have an account?
          </Link>
        </p>
      </form>
    </Shell>
  );
}
