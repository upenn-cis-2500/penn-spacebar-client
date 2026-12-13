import { useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/ui/avatar";
import { bannerUrl, fieldError, users } from "@/lib/api";
import { hexColor } from "@/lib/image";
import { cn } from "@/lib/utils";
import { useStore } from "@/store";

function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  return `${"*".repeat(Math.max(4, name?.length ?? 0))}@${domain ?? ""}`;
}

function Row({ label, value, onEdit, action = "Edit" }: { label: string; value: ReactNode; onEdit?: () => void; action?: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="text-xs font-bold uppercase tracking-wide text-muted">{label}</div>
        <div className="truncate text-[15px]">{value}</div>
      </div>
      {onEdit && (
        <Button variant="secondary" size="sm" onClick={onEdit} className="shrink-0">
          {action}
        </Button>
      )}
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string | null; children: ReactNode }) {
  // Wrapping the input in the <label> ties the two together for screen readers and clicks.
  return (
    <label className="block space-y-1.5">
      <span className={cn("block text-xs font-semibold uppercase tracking-wide", error ? "text-danger" : "text-muted")}>
        {label}
        {error && <span className="font-normal normal-case tracking-normal"> – {error}</span>}
      </span>
      {children}
    </label>
  );
}

type Errors = Record<string, string | null>;

/** A small form dialog with Cancel/Done buttons; `submit` returns field errors or nothing on success. */
function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel = "Done",
  danger,
  submit,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  submitLabel?: string;
  danger?: boolean;
  submit: () => Promise<void>;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await submit();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <form onSubmit={onSubmit} className="space-y-4">
        {children}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy} className={cn(danger && "bg-danger text-white hover:bg-danger/90")}>
            {busy ? "Working…" : submitLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

type Modal = "username" | "email" | "password" | "disable" | "delete" | null;

export function MyAccount() {
  const me = useStore((s) => s.me);
  const cdn = useStore((s) => s.instance?.cdn);
  const applyMe = useStore((s) => s.applyMe);
  const openSettings = useStore((s) => s.openSettings);
  const logout = useStore((s) => s.logout);
  const navigate = useNavigate();
  const [modal, setModal] = useState<Modal>(null);
  const [revealEmail, setRevealEmail] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Form state shared by the dialogs; reset whenever one opens.
  const [value, setValue] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  if (!me) return null;
  const banner = cdn ? bannerUrl(cdn, me) : null;
  const color = hexColor(me.accent_color);

  const show = (m: Modal, initial = "") => {
    setValue(initial);
    setPassword("");
    setNewPassword("");
    setConfirm("");
    setErrors({});
    setNotice(null);
    setModal(m);
  };

  /** Runs a PATCH /users/@me, mapping field errors onto the form. */
  async function patch(body: Parameters<typeof users.update>[0], done: string) {
    try {
      applyMe(await users.update(body));
      setModal(null);
      setNotice(done);
    } catch (e) {
      const errs: Errors = {};
      for (const f of ["username", "email", "password", "new_password"]) errs[f] = fieldError(e, f);
      if (!Object.values(errs).some(Boolean)) errs._ = (e as Error).message;
      setErrors(errs);
    }
  }

  async function removeAccount(kind: "disable" | "delete") {
    try {
      await users[kind](password);
      logout();
      navigate("/login", { replace: true });
    } catch (e) {
      const msg = (e as Error).message;
      // Spacebar answers a wrong password here with a plain 400 ("Error: Invalid Password" / "Password does not match").
      setErrors(/password/i.test(msg) ? { password: "Password does not match." } : { _: msg });
    }
  }

  const passwordField = (
    <Field label="Current password" error={errors.password}>
      <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
    </Field>
  );
  const generalError = errors._ && <p className="text-sm text-danger">{errors._}</p>;

  return (
    <div className="space-y-10">
      {notice && (
        <div role="status" className="rounded-md bg-online/15 px-3 py-2 text-sm text-online">
          {notice}
        </div>
      )}

      {/* Profile summary card, like Discord's */}
      <section className="overflow-hidden rounded-lg bg-rail">
        <div
          className={cn("h-24 bg-cover bg-center", !banner && !color && "bg-accent/60")}
          style={banner ? { backgroundImage: `url("${banner}")` } : color ? { background: color } : undefined}
        />
        <div className="flex flex-wrap items-end justify-between gap-3 px-4">
          <div className="flex items-end gap-3">
            <UserAvatar user={me} size={80} status="online" className="-mt-8 rounded-full ring-[6px] ring-rail" />
            <div className="pb-1 text-xl font-bold leading-tight">{me.global_name || me.username}</div>
          </div>
          <Button size="sm" onClick={() => openSettings("profile")} className="mb-1">
            Edit User Profile
          </Button>
        </div>
        <div className="m-4 space-y-5 rounded-lg bg-sidebar p-4">
          <Row label="Display name" value={me.global_name || <span className="text-muted">You haven't added a display name yet.</span>} onEdit={() => openSettings("profile")} />
          <Row label="Username" value={me.username} onEdit={() => show("username", me.username)} />
          <Row
            label="Email"
            value={
              me.email ? (
                <>
                  {revealEmail ? me.email : maskEmail(me.email)}{" "}
                  <button onClick={() => setRevealEmail(!revealEmail)} className="text-sm text-accent hover:underline">
                    {revealEmail ? "Hide" : "Reveal"}
                  </button>
                </>
              ) : (
                <span className="text-muted">You haven't added an email yet.</span>
              )
            }
            action={me.email ? "Edit" : "Add"}
            onEdit={() => show("email", me.email ?? "")}
          />
        </div>
      </section>

      <section className="space-y-3 border-t border-line pt-8">
        <h2 className="text-lg font-bold">Password and Authentication</h2>
        <Button onClick={() => show("password")}>Change Password</Button>
        <p className="text-sm text-muted">
          Two-factor authentication is {me.mfa_enabled ? <span className="text-online">on</span> : "off"} for this account.
        </p>
      </section>

      <section className="space-y-3 border-t border-line pt-8">
        <h2 className="text-lg font-bold">Account Removal</h2>
        <p className="text-sm text-muted">
          Disabling your account means you can't sign in until an admin turns it back on. Deleting it is permanent, and you'll need to transfer or delete any servers you own first.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button className="bg-danger text-white hover:bg-danger/90" onClick={() => show("disable")}>
            Disable Account
          </Button>
          <Button variant="secondary" className="text-danger ring-1 ring-danger/60 hover:bg-danger hover:text-white" onClick={() => show("delete")}>
            Delete Account
          </Button>
        </div>
      </section>

      <FormDialog
        open={modal === "username"}
        onOpenChange={(o) => !o && setModal(null)}
        title="Change your username"
        description="Enter a new username and your existing password."
        submit={() => patch({ username: value.trim(), password }, "Username updated.")}
      >
        <Field label="Username" error={errors.username}>
          <Input required minLength={2} maxLength={32} autoComplete="username" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
        </Field>
        {passwordField}
        {generalError}
      </FormDialog>

      <FormDialog
        open={modal === "email"}
        onOpenChange={(o) => !o && setModal(null)}
        title={me.email ? "Change your email" : "Add an email"}
        description="Enter a new email address and your existing password."
        submit={() => patch({ email: value.trim(), password }, "Email updated.")}
      >
        <Field label="Email" error={errors.email}>
          <Input type="email" required autoComplete="email" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
        </Field>
        {passwordField}
        {generalError}
      </FormDialog>

      <FormDialog
        open={modal === "password"}
        onOpenChange={(o) => !o && setModal(null)}
        title="Update your password"
        description="Enter your current password and a new password."
        submit={async () => {
          if (newPassword !== confirm) return setErrors({ confirm: "Passwords don't match." });
          await patch({ password, new_password: newPassword }, "Password changed.");
        }}
      >
        {passwordField}
        <Field label="New password" error={errors.new_password}>
          <Input type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        </Field>
        <Field label="Confirm new password" error={errors.confirm}>
          <Input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        {generalError}
      </FormDialog>

      <FormDialog
        open={modal === "disable"}
        onOpenChange={(o) => !o && setModal(null)}
        title="Disable Account"
        description="Are you sure? You'll be signed out and won't be able to sign back in until an admin re-enables your account."
        submitLabel="Disable Account"
        danger
        submit={() => removeAccount("disable")}
      >
        {passwordField}
        {generalError}
      </FormDialog>

      <FormDialog
        open={modal === "delete"}
        onOpenChange={(o) => !o && setModal(null)}
        title="Delete Account"
        description="Are you sure? This deletes your account right away and can't be undone. Servers you own must be transferred or deleted first."
        submitLabel="Delete Account"
        danger
        submit={() => removeAccount("delete")}
      >
        {passwordField}
        {generalError}
      </FormDialog>
    </div>
  );
}
