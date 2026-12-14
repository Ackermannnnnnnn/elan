import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { BottomNav, SidebarNav } from "@/components/layout/main-nav";
import { PageSkeleton } from "@/components/layout/page-header";
import { UserAvatarLink, UserChip, UserChipSkeleton } from "@/components/layout/user-chip";
import { ROUTES } from "@/config/routes";
import { getOwnProfile } from "@/data/profile";
import { ServiceWorkerRegistrar } from "@/features/notifications/service-worker";
import { RestTimerHost } from "@/features/training/session-ui";
import { requireUser } from "@/lib/auth/session";

/**
 * Garde-fou serveur : aucune page de l'espace privé n'est rendue sans session
 * vérifiée, même si `proxy.ts` était contourné ou mal configuré. Tant que
 * l'onboarding n'est pas terminé, tout mène à l'onboarding.
 */
async function AuthGate({ children }: { children: ReactNode }) {
  await requireUser();
  const profile = await getOwnProfile();
  if (!profile?.onboarding_completed_at) redirect(ROUTES.onboarding);
  return children;
}

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const t = await getTranslations("Nav");

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <a
        href="#content"
        className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-3 focus-visible:left-3 focus-visible:z-50 focus-visible:rounded-control focus-visible:bg-primary focus-visible:px-4 focus-visible:py-2 focus-visible:font-semibold focus-visible:text-primary-foreground"
      >
        {t("skipToContent")}
      </a>

      {/* Barre latérale — ordinateur */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border bg-surface px-4 py-6 lg:flex">
        <Link href={ROUTES.home} className="mb-8 self-start rounded-control px-2">
          <Logo />
        </Link>
        <SidebarNav />
        <div className="mt-auto border-t border-border pt-4">
          {/* Profil et réglages (le profil n'est plus un onglet). */}
          <Suspense fallback={<UserChipSkeleton />}>
            <UserChip />
          </Suspense>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* En-tête — mobile */}
        <header className="flex h-13 items-center justify-between bg-background px-4 pt-[env(safe-area-inset-top)] lg:hidden">
          <Link href={ROUTES.home} className="rounded-control">
            <Logo compact />
          </Link>
          <Suspense fallback={<span className="size-11" />}>
            <UserAvatarLink label={t("profile")} />
          </Suspense>
        </header>

        <main
          id="content"
          className="mx-auto w-full max-w-3xl flex-1 px-4 pt-2 pb-28 sm:px-6 lg:px-12 lg:pt-12 lg:pb-16"
        >
          <Suspense fallback={<PageSkeleton />}>
            <AuthGate>{children}</AuthGate>
          </Suspense>
          {/* Minuteur de repos : visible sur toutes les pages pendant une séance. */}
          <Suspense fallback={null}>
            <RestTimerHost />
          </Suspense>
        </main>
      </div>

      <BottomNav />
      <ServiceWorkerRegistrar />
    </div>
  );
}
