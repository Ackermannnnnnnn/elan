import { Check, Clock, Dumbbell, Play, Plus } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ActionButton } from "@/components/forms/action-button";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/config/routes";
import type { Session, WeekView } from "@/data/training";
import type { WeekEntry } from "@/domain/training-schedule";
import { startFreeSessionAction, startSessionAction } from "@/features/training/actions";
import { sessionUrl } from "@/features/training/urls";
import type { IsoDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

const utc = (date: string) => new Date(`${date}T12:00:00Z`);

/**
 * Le bloc principal de l'accueil : la séance du jour, à lancer en un geste.
 * Fond « encre » (comme un tableau d'affichage de salle), un seul bouton rouge.
 */
export async function TodaySession({
  week,
  nextWeek,
  active,
  today,
}: {
  week: WeekView;
  /** Semaine suivante, seulement s'il ne reste rien cette semaine. */
  nextWeek: WeekView | null;
  active: Session | null;
  today: IsoDate;
}) {
  const t = await getTranslations("Today.session");
  const format = await getFormatter();
  const workoutById = new Map(week.workouts.map((workout) => [workout.id, workout]));
  const todayEntries = week.days.find((day) => day.date === today)?.entries ?? [];
  const pending = todayEntries.find(
    (entry) => entry.kind === "recurring" || entry.kind === "planned",
  );
  const done = todayEntries.find((entry) => entry.kind === "done");
  const upcoming = [...week.days, ...(nextWeek?.days ?? [])]
    .filter((day) => day.date > today)
    .flatMap((day) =>
      day.entries.filter((entry) => entry.kind === "recurring" || entry.kind === "planned"),
    )[0];
  const weekday = (date: string) =>
    format.dateTime(utc(date), { weekday: "long", timeZone: "UTC" });

  const meta = (entry: WeekEntry) => {
    const workout = entry.workoutId ? workoutById.get(entry.workoutId) : undefined;
    if (!workout) return null;
    return (
      <div className="mt-3 flex flex-wrap gap-2 text-sm text-ink-muted">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1">
          <Dumbbell aria-hidden="true" className="size-4" />
          {t("exercises", { count: workout.exercises.length })}
        </span>
        {workout.estimated_minutes ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1">
            <Clock aria-hidden="true" className="size-4" />
            {t("minutes", { minutes: workout.estimated_minutes })}
          </span>
        ) : null}
      </div>
    );
  };

  let label: string;
  let title: string;
  let body = null;
  let action = null;

  if (active) {
    label = t(active.status === "paused" ? "paused" : "inProgress");
    title = active.name;
    action = (
      <Button asChild size="lg" className="w-full">
        <Link href={sessionUrl(active.id)}>
          <Play aria-hidden="true" />
          {t("resume")}
        </Link>
      </Button>
    );
  } else if (pending && pending.workoutId) {
    label = t("today");
    title = pending.name;
    body = meta(pending);
    const from =
      pending.kind === "planned" && pending.sessionId
        ? { plannedId: pending.sessionId }
        : { occurrence: pending.date };
    action = (
      <ActionButton
        action={startSessionAction.bind(null, pending.workoutId, from)}
        pendingLabel={t("starting")}
        size="lg"
        className="w-full"
      >
        <Play aria-hidden="true" />
        {t("start")}
      </ActionButton>
    );
  } else if (done) {
    label = t("doneLabel");
    title = done.name;
    body = (
      <p className="mt-2 flex items-center gap-2 text-ink-muted">
        <Check aria-hidden="true" className="size-4 text-success" />
        {upcoming
          ? t("next", { day: weekday(upcoming.date), name: upcoming.name })
          : t("wellDone")}
      </p>
    );
    action = done.sessionId ? (
      <Button
        asChild
        variant="ghost"
        className="w-full bg-white/10 text-ink-foreground hover:bg-white/15"
      >
        <Link href={sessionUrl(done.sessionId)}>{t("summary")}</Link>
      </Button>
    ) : null;
  } else if (week.program || week.workouts.length > 0) {
    label = t("restLabel");
    title = t("rest");
    body = upcoming ? (
      <p className="mt-2 text-ink-muted">
        {t("next", { day: weekday(upcoming.date), name: upcoming.name })}
      </p>
    ) : null;
    action = (
      <ActionButton
        action={startFreeSessionAction}
        pendingLabel={t("starting")}
        variant="ghost"
        className="w-full bg-white/10 text-ink-foreground hover:bg-white/15"
      >
        <Plus aria-hidden="true" />
        {t("free")}
      </ActionButton>
    );
  } else {
    label = t("noProgramLabel");
    title = t("noProgram");
    action = (
      <Button asChild size="lg" className="w-full">
        <Link href={ROUTES.trainingSetup}>{t("createProgram")}</Link>
      </Button>
    );
  }

  return (
    <section
      aria-label={t("aria")}
      className={cn("rounded-card bg-ink p-5 text-ink-foreground sm:p-6")}
    >
      <p className="text-sm font-semibold text-ink-muted">{label}</p>
      <h2 className="mt-1 font-condensed text-[2.5rem] leading-[1] font-extrabold">{title}</h2>
      {body}
      {action ? <div className="mt-5">{action}</div> : null}
    </section>
  );
}
