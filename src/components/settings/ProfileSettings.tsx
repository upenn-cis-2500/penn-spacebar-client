import { useEffect, useRef, useState, type ReactNode } from "react";
import { ImagePlus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { ProfileCard } from "@/components/ProfileCard";
import { fieldError, users } from "@/lib/api";
import { colorInt, hexColor, profileImage } from "@/lib/image";
import type { PrivateUser } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useStore } from "@/store";

// Spacebar's defaults (limits.user.maxBio / maxPronouns); the server has the final say.
const MAX_BIO = 190;
const MAX_PRONOUNS = 40;
const MAX_DISPLAY_NAME = 32;

interface Draft {
  global_name: string;
  pronouns: string;
  bio: string;
  accent_color: number | null;
  /** data: URL for a new image, null to remove, or the current hash. */
  avatar: string | null;
  banner: string | null;
}

const fromUser = (u: PrivateUser): Draft => ({
  global_name: u.global_name ?? "",
  pronouns: u.pronouns ?? "",
  bio: u.bio ?? "",
  accent_color: u.accent_color || null, // Spacebar stores "no colour" as 0
  avatar: u.avatar ?? null,
  banner: u.banner ?? null,
});

function Section({ title, hint, error, children }: { title: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <section className="space-y-2 border-b border-line pb-6">
      <div>
        <Label className={cn(error && "text-danger")}>{title}</Label>
        {hint && <p className="text-xs text-faint">{hint}</p>}
      </div>
      {children}
      {error && <p className="text-xs text-danger">{error}</p>}
    </section>
  );
}

/** Settings → Profiles: what other people see on your profile card, with a live preview. */
export function ProfileSettings() {
  const me = useStore((s) => s.me);
  const applyMe = useStore((s) => s.applyMe);
  const [draft, setDraft] = useState<Draft | null>(me ? fromUser(me) : null);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const avatarRef = useRef<HTMLInputElement>(null);
  const bannerRef = useRef<HTMLInputElement>(null);

  // Keep the form in step with the server until the user starts editing.
  const base = me ? fromUser(me) : null;
  const dirtyKeys = base && draft ? (Object.keys(base) as (keyof Draft)[]).filter((k) => base[k] !== draft[k]) : [];
  const dirty = dirtyKeys.length > 0;
  useEffect(() => {
    if (me && !dirty) setDraft(fromUser(me));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  if (!me || !draft) return null;
  // Discord sends global_name on every user; Spacebar doesn't store display names yet, so the key is missing.
  const displayNames = "global_name" in me;
  const set = (patch: Partial<Draft>) => {
    setSaved(false);
    // Functional update: image picks resolve asynchronously and mustn't undo edits made meanwhile.
    setDraft((d) => (d ? { ...d, ...patch } : d));
  };

  async function pickImage(kind: "avatar" | "banner", file: File | undefined) {
    if (!file) return;
    try {
      setErrors((e) => ({ ...e, [kind]: null }));
      set({ [kind]: await profileImage(file, kind) });
    } catch (e) {
      setErrors((x) => ({ ...x, [kind]: (e as Error).message }));
    }
  }

  async function save() {
    if (!draft || !base) return;
    setSaving(true);
    setErrors({});
    const errs: Record<string, string | null> = {};
    const changed = (k: keyof Draft) => dirtyKeys.includes(k);
    try {
      // Avatar and display name live on the user; the rest on the profile (Discord's split).
      const account: Parameters<typeof users.update>[0] = {};
      if (changed("avatar")) account.avatar = draft.avatar;
      if (changed("global_name")) account.global_name = draft.global_name.trim() || null;
      if (Object.keys(account).length) {
        try {
          applyMe(await users.update(account));
        } catch (e) {
          errs.avatar = fieldError(e, "avatar");
          errs.global_name = fieldError(e, "global_name");
          if (!errs.avatar && !errs.global_name) errs._ = (e as Error).message;
        }
      }
      const profile: Parameters<typeof users.updateProfile>[0] = {};
      if (changed("bio")) profile.bio = draft.bio;
      if (changed("pronouns")) profile.pronouns = draft.pronouns.trim();
      if (changed("accent_color")) profile.accent_color = draft.accent_color;
      if (changed("banner")) profile.banner = draft.banner;
      if (Object.keys(profile).length) {
        try {
          applyMe(await users.updateProfile(profile));
        } catch (e) {
          for (const f of ["bio", "pronouns", "accent_color", "banner"]) errs[f] = fieldError(e, f);
          if (!Object.values(errs).some(Boolean)) errs._ = (e as Error).message;
        }
      }
    } finally {
      setSaving(false);
    }
    setErrors(errs);
    if (!Object.values(errs).some(Boolean)) {
      // The server swaps uploaded images for hashes, so start over from what it now has.
      const fresh = useStore.getState().me;
      if (fresh) setDraft(fromUser(fresh));
      setSaved(true);
    }
  }

  // The preview shows the draft, including images that haven't been uploaded yet.
  const preview = {
    ...me,
    global_name: draft.global_name.trim() || null,
    pronouns: draft.pronouns,
    bio: draft.bio,
    accent_color: draft.accent_color,
    avatar: draft.avatar,
    banner: draft.banner,
  };
  const accentHex = hexColor(draft.accent_color);

  return (
    <>
    <div className="flex flex-col-reverse gap-8 lg:flex-row">
      <div className="min-w-0 flex-1 space-y-6">
        <Section
          title="Display name"
          hint={displayNames ? "Shown instead of your username in chats and the member list." : "This server doesn't support display names yet, so people see your username."}
          error={errors.global_name}
        >
          <Input
            value={draft.global_name}
            maxLength={MAX_DISPLAY_NAME}
            placeholder={me.username}
            disabled={!displayNames}
            onChange={(e) => set({ global_name: e.target.value })}
          />
        </Section>

        <Section title="Pronouns" error={errors.pronouns}>
          <Input value={draft.pronouns} maxLength={MAX_PRONOUNS} placeholder="Add your pronouns" onChange={(e) => set({ pronouns: e.target.value })} />
        </Section>

        <Section title="Avatar" hint="We'll crop it to a square. PNG keeps transparency." error={errors.avatar}>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => avatarRef.current?.click()}>
              <ImagePlus className="h-4 w-4" /> Change Avatar
            </Button>
            {draft.avatar && (
              <Button size="sm" variant="ghost" onClick={() => set({ avatar: null })}>
                Remove Avatar
              </Button>
            )}
          </div>
          <input ref={avatarRef} type="file" aria-label="Upload avatar" accept="image/*" hidden onChange={(e) => (pickImage("avatar", e.target.files?.[0]), (e.target.value = ""))} />
        </Section>

        <Section title="Profile banner" hint="A wide image across the top of your profile (shown at 5:2)." error={errors.banner}>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => bannerRef.current?.click()}>
              <ImagePlus className="h-4 w-4" /> Change Banner
            </Button>
            {draft.banner && (
              <Button size="sm" variant="ghost" onClick={() => set({ banner: null })}>
                Remove Banner
              </Button>
            )}
          </div>
          <input ref={bannerRef} type="file" aria-label="Upload banner" accept="image/*" hidden onChange={(e) => (pickImage("banner", e.target.files?.[0]), (e.target.value = ""))} />
        </Section>

        <Section title="Banner color" hint="Used when you don't have a banner image." error={errors.accent_color}>
          <div className="flex items-center gap-3">
            <input
              type="color"
              aria-label="Banner color"
              value={accentHex ?? "#6d5df6"}
              onChange={(e) => set({ accent_color: colorInt(e.target.value) })}
              className="h-9 w-14 cursor-pointer rounded border border-line bg-transparent"
            />
            <span className="font-mono text-sm text-muted">{accentHex ?? "Default"}</span>
            {draft.accent_color !== null && (
              <Button variant="ghost" size="sm" onClick={() => set({ accent_color: null })}>
                <RotateCcw className="h-3.5 w-3.5" /> Default
              </Button>
            )}
          </div>
        </Section>

        <Section title="About me" hint="You can use markdown and links." error={errors.bio}>
          <div className="relative">
            <textarea
              value={draft.bio}
              maxLength={MAX_BIO}
              rows={4}
              aria-label="About me"
              onChange={(e) => set({ bio: e.target.value })}
              className="w-full resize-y rounded-md border border-line bg-rail p-2.5 text-sm text-fg placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-accent/60"
            />
            <span className="pointer-events-none absolute bottom-2 right-3 text-xs tabular-nums text-faint">{MAX_BIO - draft.bio.length}</span>
          </div>
        </Section>

        {errors._ && <p className="text-sm text-danger">{errors._}</p>}
        {saved && !dirty && (
          <p role="status" className="text-sm text-online">
            Profile saved.
          </p>
        )}
      </div>

      <div className="self-start lg:sticky lg:top-4 lg:w-[300px]">
        <Label>Preview</Label>
        <ProfileCard user={preview} status="online" className="mt-2 shadow-xl shadow-black/30 ring-1 ring-line" />
      </div>
    </div>

      {/* Discord's "unsaved changes" bar */}
      {dirty && (
        <div role="region" aria-label="Unsaved changes" className="sticky bottom-4 z-10 mt-6 flex items-center justify-between gap-3 rounded-lg bg-rail p-2.5 pl-4 shadow-2xl shadow-black/50 ring-1 ring-line">
          <span className="text-sm font-medium">Careful — you have unsaved changes!</span>
          <div className="flex shrink-0 gap-2">
            <Button variant="ghost" size="sm" onClick={() => (setDraft(fromUser(me)), setErrors({}))}>
              Reset
            </Button>
            <Button size="sm" disabled={saving} onClick={save} className="bg-online text-white hover:bg-online/90">
              {saving ? "Saving…" : "Save Changes"}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
