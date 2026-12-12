import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { api } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import type { Guild } from "@/lib/types";
import { useStore } from "@/store";

export function CreateGuildDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const me = useStore((s) => s.me);
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [invite, setInvite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setError(null);
    try {
      const guildId = await fn();
      onOpenChange(false);
      setName("");
      setInvite("");
      navigate(`/channels/${guildId}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const create = (e: FormEvent) => {
    e.preventDefault();
    run(async () => (await api<Guild>("/guilds", { method: "POST", json: { name } })).id);
  };

  const join = (e: FormEvent) => {
    e.preventDefault();
    const code = invite.trim().replace(/\/+$/, "").split("/").pop()!;
    run(async () => {
      const res = await api<{ guild?: { id: string }; guild_id?: string }>(`/invites/${code}`, { method: "POST" });
      return res.guild?.id ?? res.guild_id ?? "@me";
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Add a server" description="Create your own space, or join one with an invite.">
      <form onSubmit={create} className="space-y-2">
        <Label htmlFor="guild-name">Server name</Label>
        <div className="flex gap-2">
          <Input id="guild-name" placeholder={me ? `${me.username}'s server` : "My server"} value={name} onChange={(e) => setName(e.target.value)} required />
          <Button disabled={busy}>Create</Button>
        </div>
      </form>
      <div className="my-5 flex items-center gap-3 text-xs uppercase text-faint">
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
      <form onSubmit={join} className="space-y-2">
        <Label htmlFor="invite">Invite link or code</Label>
        <div className="flex gap-2">
          <Input id="invite" placeholder="https://…/invite/aBcD1234 or aBcD1234" value={invite} onChange={(e) => setInvite(e.target.value)} required />
          <Button variant="secondary" disabled={busy}>
            Join
          </Button>
        </div>
      </form>
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
    </Dialog>
  );
}
