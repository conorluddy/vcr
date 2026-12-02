import type { ReactNode } from "react";
import type { Navigate } from "../routing/useRoute";
import { useThemeContext } from "../theme/ThemeContext";
import { AppShell } from "./AppShell";

// === PUBLIC API ===

export interface ScreenFrameProps {
  title: string;
  navigate: Navigate;
  /** Right after the title: round chips, variant counters. */
  titleAdornment?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}

/** Every screen renders inside this: the shell with the current theme, its title and its top-bar actions. */
export function ScreenFrame({ title, navigate, titleAdornment, actions, children }: ScreenFrameProps) {
  const { theme, toggleTheme } = useThemeContext();
  return (
    <AppShell
      title={title}
      navigate={navigate}
      theme={theme}
      onToggleTheme={toggleTheme}
      titleAdornment={titleAdornment}
      actions={actions}
    >
      {children}
    </AppShell>
  );
}
