import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Loader2 } from "lucide-react";
import { api, guildIconUrl, getInstance, tokenStore } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { initials } from "@/lib/utils";
import { pendingInvite } from "@/lib/invite";
import { useStore } from "@/store";

interface InviteInfo {
  code: string;
  guild?: { id: string; name: string; icon?: string | null; description?: string | null };
  inviter?: { username: string; global_name?: string | null };
  approximate_member_count?: number;
  approximate_presence_count?: number;
}

/** Landing page for invite links: shows the server, then joins it (after sign-in if needed). */
export function InvitePage() {
  const { code = "" } = useParams();
  const navigate = useNavigate();
  const signedIn = !!tokenStore.get();
  const guilds = useStore((s) => s.guilds);
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [cdn, setCdn] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getInstance().then((i) => setCdn(i.cdn));
    api<InviteInfo>(`/invites/${encodeURIComponent(code)}?with_counts=true`)
      .then(setInfo)
      .catch(() => setError("This invite is invalid or has expired."));
  }, [code]);

  const alreadyIn = info?.guild && guilds[info.guild.id];

  async function accept() {
    if (!signedIn) {
      pendingInvite.set(code);
      navigate("/login");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ guild?: { id: string }; guild_id?: string }>(`/invites/${encodeURIComponent(code)}`, { method: "POST" });
      pendingInvite.clear();
      navigate(`/channels/${res.guild?.id ?? res.guild_id ?? info?.guild?.id ?? "@me"}`, { replace: true });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const icon = cdn && info?.guild ? guildIconUrl(cdn, info.guild) : null;
  const inviter = info?.inviter ? info.inviter.global_name || info.inviter.username : null;

  return (
    <div className="flex min-h-full items-center justify-center bg-[radial-gradient(ellipse_at_top,_#2b2552_0%,_#12131a_60%)] p-4">
      <div className="w-full max-w-md rounded-2xl bg-sidebar/95 p-8 text-center shadow-2xl shadow-black/50 ring-1 ring-white/5">
        {!info && !error && <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted" />}
        {info?.guild && (
          <>
            <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center overflow-hidden rounded-3xl bg-accent text-2xl font-semibold text-white">
              {icon ? <img src={icon} alt="" className="h-full w-full object-cover" /> : initials(info.guild.name)}
            </div>
            <p className="text-sm text-muted">{inviter ? `${inviter} invited you to join` : "You've been invited to join"}</p>
            <h1 className="mt-1 text-2xl font-bold">{info.guild.name}</h1>
            {info.approximate_member_count != null && (
              <p className="mt-2 text-sm text-muted">
                {info.approximate_presence_count != null && (
                  <>
                    <span className="mr-1 inline-block h-2 w-2 rounded-full bg-online" />
                    {info.approximate_presence_count} online ·{" "}
                  </>
                )}
                {info.approximate_member_count} members
              </p>
            )}
            {alreadyIn ? (
              <Button className="mt-6 w-full" onClick={() => navigate(`/channels/${info.guild!.id}`)}>
                You're already a member. Open server
              </Button>
            ) : (
              <Button className="mt-6 w-full" onClick={accept} disabled={busy}>
                {signedIn ? "Accept invite" : "Sign in to accept"}
              </Button>
            )}
            {!signedIn && (
              <p className="mt-3 text-sm text-muted">
                New here?{" "}
                <Link to="/register" onClick={() => pendingInvite.set(code)} className="text-accent hover:underline">
                  Create an account
                </Link>
              </p>
            )}
          </>
        )}
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        {error && !info && (
          <Link to="/" className="mt-4 inline-block text-sm text-accent hover:underline">
            Continue to Spacebar
          </Link>
        )}
      </div>
    </div>
  );
}
