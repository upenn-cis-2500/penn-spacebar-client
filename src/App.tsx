import { useEffect } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { TooltipProvider } from "@/components/ui/tooltip";
import { tokenStore } from "@/lib/api";
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from "@/pages/Auth";
import { AppShell } from "@/pages/AppShell";
import { useStore } from "@/store";

const router = createBrowserRouter(
  [
    { path: "/", element: <Navigate to="/channels/@me" replace /> },
    { path: "/login", element: <LoginPage /> },
    { path: "/register", element: <RegisterPage /> },
    { path: "/forgot-password", element: <ForgotPasswordPage /> },
    { path: "/reset-password", element: <ResetPasswordPage /> },
    { path: "/channels/:guildId/:channelId?", element: <AppShell /> },
    { path: "*", element: <Navigate to="/channels/@me" replace /> },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, "") },
);

// Resume a saved session before the first render.
const saved = tokenStore.get();
if (saved) useStore.getState().start(saved);

export default function App() {
  const status = useStore((s) => s.status);
  useEffect(() => {
    document.title = status === "reconnecting" ? "Spacebar (reconnecting)" : "Spacebar";
  }, [status]);
  return (
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>
  );
}
