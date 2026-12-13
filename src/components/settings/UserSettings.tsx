import { useEffect, useState } from "react";
import * as D from "@radix-ui/react-dialog";
import { useNavigate } from "react-router";
import { ArrowLeft, ChevronRight, LogOut, Palette, UserCircle, UserRound, X } from "lucide-react";
import { auth } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useStore, type SettingsTab } from "@/store";
import { AppearanceSettings } from "./AppearanceSettings";
import { MyAccount } from "./MyAccount";
import { ProfileSettings } from "./ProfileSettings";

const TABS: { id: SettingsTab; label: string; group: string; icon: typeof Palette }[] = [
  { id: "account", label: "My Account", group: "User Settings", icon: UserCircle },
  { id: "profile", label: "Profiles", group: "User Settings", icon: UserRound },
  { id: "appearance", label: "Appearance", group: "App Settings", icon: Palette },
];

/**
 * Discord-style full-screen User Settings: a category list on the left and the
 * chosen page on the right. On phones the list and the page are separate
 * screens with a back button.
 */
export function UserSettings() {
  const tab = useStore((s) => s.settingsTab);
  const openSettings = useStore((s) => s.openSettings);
  const applyMe = useStore((s) => s.applyMe);
  const logout = useStore((s) => s.logout);
  const navigate = useNavigate();
  // Phones show one screen at a time: the page, or (after Back) the category list.
  const [mobilePage, setMobilePage] = useState(true);
  const open = tab !== null;

  // READY's user can be stale or partial (e.g. no email on some servers), so refresh on open.
  useEffect(() => {
    if (open) auth.me().then(applyMe).catch(() => {});
  }, [open, applyMe]);

  const pick = (id: SettingsTab) => {
    openSettings(id);
    setMobilePage(true);
  };
  const current = TABS.find((t) => t.id === tab) ?? TABS[0]!;
  const groups = [...new Set(TABS.map((t) => t.group))];

  return (
    <D.Root
      open={open}
      onOpenChange={(o) => {
        if (o) return;
        openSettings(null);
        setMobilePage(true);
      }}
    >
      <D.Portal>
        <D.Content
          className="fixed inset-0 z-40 flex bg-pane text-fg data-[state=open]:animate-[settings-in_160ms_ease-out] focus:outline-none"
          aria-describedby={undefined}
        >
          <D.Title className="sr-only">User Settings</D.Title>

          {/* Category list */}
          <nav
            aria-label="Settings categories"
            className={cn("w-full flex-col overflow-y-auto bg-sidebar md:flex md:w-auto md:flex-[1_0_218px] md:items-end", mobilePage ? "hidden" : "flex")}
          >
            <div className="w-full px-3 py-4 md:w-[218px] md:px-2 md:py-14">
              <div className="mb-3 flex items-center justify-between px-2 md:hidden">
                <h2 className="text-lg font-bold">Settings</h2>
                <D.Close className="rounded-full p-2 text-muted hover:bg-hover hover:text-fg" aria-label="Close settings">
                  <X className="h-5 w-5" />
                </D.Close>
              </div>
              {groups.map((g) => (
                <div key={g} className="mb-2">
                  <div className="px-2.5 pb-1.5 pt-2 text-xs font-bold uppercase tracking-wide text-faint">{g}</div>
                  {TABS.filter((t) => t.group === g).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => pick(t.id)}
                      aria-current={t.id === tab ? "page" : undefined}
                      className={cn(
                        "mb-0.5 flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[15px] md:py-1.5",
                        t.id === tab ? "md:bg-active md:text-active-fg" : "text-muted hover:bg-hover hover:text-fg",
                      )}
                    >
                      <t.icon className="h-4 w-4 md:hidden" />
                      <span className="flex-1">{t.label}</span>
                      <ChevronRight className="h-4 w-4 text-faint md:hidden" />
                    </button>
                  ))}
                </div>
              ))}
              <div className="mx-2.5 my-2 border-t border-line" />
              <button
                onClick={() => {
                  logout();
                  navigate("/login");
                }}
                className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-[15px] text-danger hover:bg-hover md:py-1.5"
              >
                Log Out <LogOut className="h-4 w-4" />
              </button>
            </div>
          </nav>

          {/* Page */}
          <main className={cn("min-w-0 flex-[1_1_800px] overflow-y-auto md:flex", mobilePage ? "flex" : "hidden")}>
            <div className="w-full max-w-[740px] px-4 pb-24 pt-4 md:px-10 md:pt-14">
              <div className="mb-5 flex items-center gap-2">
                <button onClick={() => setMobilePage(false)} className="-ml-2 rounded-full p-2 text-muted hover:bg-hover hover:text-fg md:hidden" aria-label="Back to settings">
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <h1 className="text-xl font-bold">{current.label}</h1>
              </div>
              {current.id === "account" && <MyAccount />}
              {current.id === "profile" && <ProfileSettings />}
              {current.id === "appearance" && <AppearanceSettings />}
            </div>
            <div className="hidden shrink-0 pt-14 md:block">
              <D.Close className="group flex flex-col items-center gap-1 text-xs font-semibold text-muted" aria-label="Close settings">
                <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-muted group-hover:border-fg group-hover:text-fg">
                  <X className="h-4 w-4" />
                </span>
                ESC
              </D.Close>
            </div>
          </main>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
