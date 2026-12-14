import { CalendarCheck, ChefHat, Dumbbell, TrendingUp, type LucideIcon } from "lucide-react";
import { ROUTES } from "@/config/routes";

export type NavKey = "home" | "nutrition" | "training" | "progress";

/** `section` : préfixe des pages de l'onglet (l'onglet Cuisine ouvre le menu de la semaine). */
export type NavItem = { key: NavKey; href: string; section: string; icon: LucideIcon };

/**
 * Quatre onglets, dans l'ordre d'usage : la journée, la salle, la cuisine, les
 * progrès. Le profil (réglages) est derrière l'avatar, en haut de l'écran.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { key: "home", href: ROUTES.home, section: ROUTES.home, icon: CalendarCheck },
  { key: "training", href: ROUTES.training, section: ROUTES.training, icon: Dumbbell },
  { key: "nutrition", href: ROUTES.mealPlan, section: ROUTES.nutrition, icon: ChefHat },
  { key: "progress", href: ROUTES.progress, section: ROUTES.progress, icon: TrendingUp },
];

export function isActivePath(pathname: string, href: string): boolean {
  if (href === ROUTES.home) return pathname === ROUTES.home;
  return pathname === href || pathname.startsWith(`${href}/`);
}
