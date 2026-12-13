import { useEffect } from "react";
import { UserAvatar } from "@/components/ui/avatar";
import { UserPopover } from "@/components/UserPopover";
import type { Member, Role } from "@/lib/types";
import { useStore } from "@/store";

const hex = (c: number) => (c ? `#${c.toString(16).padStart(6, "0")}` : undefined);

export function MemberList({ guildId }: { guildId: string }) {
  const guild = useStore((s) => s.guilds[guildId]);
  const members = useStore((s) => s.members[guildId]);
  const presences = useStore((s) => s.presences);
  const meId = useStore((s) => s.me?.id);
  const loadMembers = useStore((s) => s.loadMembers);

  const status = useStore((s) => s.status);

  useEffect(() => {
    if (status === "ready") loadMembers(guildId);
  }, [guildId, status, loadMembers]);

  if (!guild) return null;
  const roles = new Map(guild.roles.map((r) => [r.id, r]));
  const topRole = (m: Member, filter: (r: Role) => boolean) =>
    m.roles
      .map((id) => roles.get(id))
      .filter((r): r is Role => !!r && filter(r))
      .sort((a, b) => b.position - a.position)[0];

  // Group by highest hoisted role, then everyone else.
  const groups = new Map<string, { title: string; position: number; list: Member[] }>();
  for (const m of members ?? []) {
    const hoisted = topRole(m, (r) => r.hoist);
    const key = hoisted?.id ?? "members";
    const g = groups.get(key) ?? { title: hoisted?.name ?? "Members", position: hoisted?.position ?? -1, list: [] };
    g.list.push(m);
    groups.set(key, g);
  }
  const sorted = [...groups.values()].sort((a, b) => b.position - a.position);

  return (
    <aside aria-label="Members" className="hidden w-60 shrink-0 overflow-y-auto bg-sidebar px-2 py-4 lg:block">
      {!members && <p className="px-2 text-sm text-faint">Loading members…</p>}
      {sorted.map((g) => (
        <div key={g.title} className="mb-4">
          <h3 className="mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-faint">
            {g.title} — {g.list.length}
          </h3>
          {g.list
            .sort((a, b) => (a.nick || a.user.username).localeCompare(b.nick || b.user.username))
            .map((m) => {
              const color = hex(topRole(m, (r) => r.color !== 0)?.color ?? 0);
              const status = presences[m.user.id] ?? (m.user.id === meId ? "online" : "offline");
              return (
                <UserPopover key={m.user.id} user={m.user} guildId={guildId} side="left">
                  <button className={`flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-hover/60 ${status === "offline" ? "opacity-50" : ""}`}>
                    <UserAvatar user={m.user} size={32} status={status} />
                    <span className="truncate text-[15px] font-medium" style={{ color }}>
                      {m.nick || m.user.global_name || m.user.username}
                    </span>
                  </button>
                </UserPopover>
              );
            })}
        </div>
      ))}
    </aside>
  );
}
