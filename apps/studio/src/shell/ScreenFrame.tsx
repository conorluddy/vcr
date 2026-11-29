import type { ReactNode } from "react";
import type { Navigate } from "../routing/useRoute";
import { useThemeContext } from "../theme/ThemeContext";
import { AppShell } from "./AppShell";

// === PUBLIC API ===

export interface ScreenFrameProps {
  title: string;
  navigate: Navigate;
  actions?: ReactNode;
  children: ReactNode;
}

/** Every screen renders inside this: the shell with the current theme, its title and its top-bar actions. */
export function ScreenFrame({ title, navigate, actions, children }: ScreenFrameProps) {
  const { theme, toggleTheme } = useThemeContext();
  return (
    <AppShell title={title} navigate={navigate} theme={theme} onToggleTheme={toggleTheme} actions={actions}>
      {children}
    </AppShell>
  );
}
