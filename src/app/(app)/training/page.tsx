import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  History,
  MoreHorizontal,
  Play,
  Plus,
  Settings2,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ActionButton } from "@/components/forms/action-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/config/routes";
import { getToday } from "@/data/profile";
import { getActiveSession, getWeekSchedule } from "@/data/training";
import { resolveWeekStart, type WeekEntry } from "@/domain/training-schedule";
import {
  cancelPlannedAction,
  moveOccurrenceAction,
  reschedulePlannedAction,
  startFreeSessionAction,
  startSessionAction,
} from "@/features/training/actions";
import { QuickMove } from "@/features/training/quick-move";
import {
  libraryUrl,
  newWorkoutUrl,
  occurrenceUrl,
  planOnDateUrl,
  plannedUrl,
  sessionUrl,
  workoutUrl,
} from "@/features/training/urls";
import { addDays, startOfIsoWeek } from "@/lib/dates";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Training");
  return { title: t("title") };
}

const utc = (date: string) => new Date(`${date}T12:00:00Z`);

export default async function TrainingPage({ searchParams }: PageProps<"/training">) {
  const { semaine } = await searchParams;
  const today = await getToday();
  const weekStart = resolveWeekStart(typeof semaine === "string" ? semaine : undefined, today);
  const [week, active, t, format] = await Promise.all([
    getWeekSchedule(weekStart, today),
    getActiveSession(),
    getTranslations("Training"),
    getFormatter(),
  ]);
  const currentWeek = startOfIsoWeek(today);
  const dayLabel = (date: string) =>
    format.dateTime(utc(date), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const shortDay = (date: string) =>
    format.dateTime(utc(date), { weekday: "long", day: "numeric", timeZone: "UTC" });
  const weekHref = (monday: string) =>
    monday === currentWeek ? ROUTES.training : `${ROUTES.training}?semaine=${monday}`;
  const workoutById = new Map(week.workouts.map((workout) => [workout.id, workout]));
  
  const startButton = (entry: WeekEntry, primary: boolean) => {
    if (active || !entry.workoutId) return null;
    const workout = workoutById.get(entry.workoutId);
    if (!workout || workout.exercises.length === 0) return null;
    const from =
      entry.kind === "planned" && entry.sessionId
        ? { plannedId: entry.sessionId }
        : { occurrence: entry.date };
    return (
      <ActionButton
        action={startSessionAction.bind(null, entry.workoutId, from)}
        pendingLabel={t("starting")}
        size="sm"
        variant={primary ? "primary" : "secondary"}
      >
        <Play aria-hidden="true" />
        {entry.past ? t("entry.doNow") : t("start")}
      </ActionButton>
    );
  };

  const organizeHref = (entry: WeekEntry) =>
    entry.kind === "recurring" && entry.workoutId
      ? occurrenceUrl(entry.workoutId, entry.date)
      : entry.sessionId
        ? plannedUrl(entry.sessionId)
        : null;

  const organizeLink = (entry: WeekEntry) => {
    const href = organizeHref(entry);
    if (!href) return null;
    return (
      <Button asChild variant="ghost" size="icon">
        <Link
          href={href}
          aria-label={t("entry.organizeLabel", { name: entry.name, date: dayLabel(entry.date) })}
          title={t("entry.organize")}
        >
          <MoreHorizontal aria-hidden="true" />
        </Link>
      </Button>
    );
  };

  /** Jours de la semaine affichée où déplacer la séance (à partir d'aujourd'hui). */
  const quickMove = (entry: WeekEntry) => {
    const href = organizeHref(entry);
    if (!href) return null;
    const targets = week.days
      .filter((day) => day.date !== entry.date && day.date >= today)
      .flatMap((day) => {
        const action =
          entry.kind === "recurring" && entry.workoutId
            ? moveOccurrenceAction.bind(null, entry.workoutId, entry.date, { date: day.date })
            : entry.kind === "planned" && entry.sessionId
              ? reschedulePlannedAction.bind(null, entry.sessionId, { date: day.date })
              : null;
        return action
          ? [
              {
                date: day.date,
                short: format.dateTime(utc(day.date), {
                  weekday: "short",
                  day: "numeric",
                  timeZone: "UTC",
                }),
                long: dayLabel(day.date),
                action,
              },
            ]
          : [];
      });
    return <QuickMove name={entry.name} targets={targets} moreHref={href} />;
  };

  const renderEntry = (entry: WeekEntry, isToday: boolean) => {
    const workout = entry.workoutId ? workoutById.get(entry.workoutId) : undefined;
    const summary = workout
      ? t("workoutSummary", {
          count: workout.exercises.length,
          minutes: workout.estimated_minutes ?? 0,
        })
      : null;
    const title =
      (entry.kind === "done" || entry.kind === "active") && entry.sessionId ? (
        <Link
          href={sessionUrl(entry.sessionId)}
          className="font-medium underline-offset-4 hover:underline"
        >
          {entry.name}
        </Link>
      ) : workout ? (
        <Link
          href={workoutUrl(workout.id)}
          className="font-medium underline-offset-4 hover:underline"
        >
          {entry.name}
        </Link>
      ) : (
        <span className="font-medium">{entry.name}</span>
      );
    const muted = entry.kind === "skipped" || (entry.kind === "recurring" && entry.past);

    return (
      <li key={entry.key} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <span className={cn("min-w-0", muted && "text-muted-foreground")}>
          <span className={cn("block", entry.kind === "skipped" && "line-through")}>{title}</span>
          <span className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            {entry.kind === "done" ? (
              <Badge variant="primary">
                <Check aria-hidden="true" className="size-3.5" />
                {t("entry.done")}
              </Badge>
            ) : null}
            {entry.kind === "active" ? <Badge variant="primary">{t("entry.active")}</Badge> : null}
            {entry.kind === "planned" ? (
              <Badge>
                {entry.movedFrom
                  ? t("entry.moved", { day: shortDay(entry.movedFrom) })
                  : t("entry.added")}
              </Badge>
            ) : null}
            {entry.kind === "skipped" ? <Badge>{t("entry.skipped")}</Badge> : null}
            {entry.kind === "recurring" && entry.past ? <Badge>{t("entry.missed")}</Badge> : null}
            {summary && entry.kind !== "done" && entry.kind !== "skipped" ? (
              <span>{summary}</span>
            ) : null}
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-1">
          {entry.kind === "active" && entry.sessionId ? (
            <Button asChild size="sm">
              <Link href={sessionUrl(entry.sessionId)}>{t("resume")}</Link>
            </Button>
          ) : null}
          {entry.kind === "recurring" || entry.kind === "planned"
            ? startButton(entry, isToday)
            : null}
          {entry.kind === "skipped" && entry.sessionId ? (
            <ActionButton
              action={cancelPlannedAction.bind(null, entry.sessionId)}
              pendingLabel="…"
              size="sm"
              variant="ghost"
            >
              {t("entry.restore")}
            </ActionButton>
          ) : null}
          {entry.kind === "recurring" || entry.kind === "planned" ? quickMove(entry) : null}
          {entry.kind === "recurring" || entry.kind === "planned" ? organizeLink(entry) : null}
        </span>
      </li>
    );
  };

  const iconLink = (href: string, label: string, icon: React.ReactNode) => (
    <Button asChild variant="ghost" size="icon">
      <Link href={href} aria-label={label} title={label}>
        {icon}
      </Link>
    </Button>
  );

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h1 className="font-condensed text-[2rem] leading-tight font-extrabold">{t("title")}</h1>
        <div className="-mr-2 flex items-center">
          {iconLink(ROUTES.trainingHistory, t("history.title"), <History aria-hidden="true" />)}
          {iconLink(libraryUrl, t("libraryLink"), <BookOpen aria-hidden="true" />)}
          {week.program
            ? iconLink(ROUTES.trainingSetup, t("editProgram"), <Settings2 aria-hidden="true" />)
            : null}
        </div>
      </div>

      {active &&
      !week.days.some((day) => day.entries.some((entry) => entry.kind === "active")) ? (
        <Link
          href={sessionUrl(active.id)}
          className="mb-4 flex items-center gap-3 rounded-card bg-ink p-4 text-ink-foreground"
        >
          <Play aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-ink-muted">
              {t(active.status === "paused" ? "entry.paused" : "entry.active")}
            </span>
            <span className="block truncate font-condensed text-xl font-extrabold">
              {active.name}
            </span>
          </span>
          <span className="rounded-control bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">
            {t("resume")}
          </span>
        </Link>
      ) : null}

      {!week.program ? (
        <section className="mb-4 rounded-card bg-surface p-5">
          <h2 className="text-xl font-bold">{t("empty.titleShort")}</h2>
          <p className="mt-1 text-muted-foreground">{t("empty.leadShort")}</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Button asChild size="lg">
              <Link href={ROUTES.trainingSetup}>{t("empty.action")}</Link>
            </Button>
            <Button asChild variant="secondary" size="lg">
              <Link href={newWorkoutUrl()}>{t("empty.custom")}</Link>
            </Button>
          </div>
        </section>
      ) : (
        <section aria-labelledby="week-title" className="mb-5">
          <div className="mb-1 flex items-center justify-between gap-2">
            <h2 id="week-title" className="text-base font-bold">
              {weekStart === currentWeek
                ? t("weekNav.thisWeek")
                : t("weekNav.range", {
                    from: format.dateTime(utc(weekStart), {
                      day: "numeric",
                      month: "short",
                      timeZone: "UTC",
                    }),
                    to: format.dateTime(utc(addDays(weekStart, 6)), {
                      day: "numeric",
                      month: "short",
                      timeZone: "UTC",
                    }),
                  })}
            </h2>
            <nav aria-label={t("week")} className="-mr-2 flex items-center">
              <Button asChild variant="ghost" size="icon">
                <Link href={weekHref(addDays(weekStart, -7))} aria-label={t("weekNav.previous")}>
                  <ChevronLeft aria-hidden="true" />
                </Link>
              </Button>
              {weekStart !== currentWeek ? (
                <Button asChild variant="ghost" size="sm">
                  <Link href={ROUTES.training}>{t("weekNav.current")}</Link>
                </Button>
              ) : null}
              <Button asChild variant="ghost" size="icon">
                <Link href={weekHref(addDays(weekStart, 7))} aria-label={t("weekNav.next")}>
                  <ChevronRight aria-hidden="true" />
                </Link>
              </Button>
            </nav>
          </div>
          <ol className="overflow-hidden rounded-card bg-surface">
            {week.days.map((day) => {
              const rest = day.entries.length === 0;
              return (
                <li
                  key={day.date}
                  className={cn(
                    "flex items-start gap-3 border-b border-border pr-2 pl-3 last:border-b-0",
                    rest ? "py-1.5" : "py-3",
                    day.isToday && "border-l-4 border-l-primary pl-2",
                  )}
                >
                  <span className="w-11 shrink-0 pt-0.5 text-center leading-tight">
                    <span
                      className={cn(
                        "block text-xs font-semibold uppercase",
                        day.isToday ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      {format.dateTime(utc(day.date), { weekday: "short", timeZone: "UTC" })}
                    </span>
                    <span
                      className={cn(
                        "block font-condensed font-extrabold tabular-nums",
                        rest ? "text-base" : "text-xl",
                        rest && !day.isToday && "text-muted-foreground",
                      )}
                    >
                      {format.dateTime(utc(day.date), { day: "numeric", timeZone: "UTC" })}
                    </span>
                  </span>
                  <div className="flex min-w-0 flex-1 items-start gap-1">
                    {rest ? (
                      <span className="flex-1 pt-1.5 text-sm text-muted-foreground">
                        {t("restDay")}
                      </span>
                    ) : (
                      <ul className="flex min-w-0 flex-1 flex-col gap-3">
                        {day.entries.map((entry) => renderEntry(entry, day.isToday))}
                      </ul>
                    )}
                    <Button asChild variant="ghost" size="icon" className="size-9 shrink-0">
                      <Link
                        href={planOnDateUrl(day.date)}
                        aria-label={t("entry.addOnDay", { date: dayLabel(day.date) })}
                      >
                        <Plus aria-hidden="true" className="text-muted-foreground" />
                      </Link>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <section aria-labelledby="workouts-title">
        <h2 id="workouts-title" className="mb-1 text-base font-bold">
          {t("myWorkouts")}
        </h2>
        <ul className="overflow-hidden rounded-card bg-surface">
          {[...week.workouts]
            .sort((a, b) => (a.weekday ?? 8) - (b.weekday ?? 8))
            .map((workout) => (
              <li
                key={workout.id}
                className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 last:border-b-0"
              >
                <Link href={workoutUrl(workout.id)} className="group min-w-0 flex-1">
                  <span className="block truncate font-medium group-hover:underline">
                    {workout.name}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {t("workoutSummary", {
                      count: workout.exercises.length,
                      minutes: workout.estimated_minutes ?? 0,
                    })}
                  </span>
                </Link>
                {active || workout.exercises.length === 0 ? null : (
                  <ActionButton
                    action={startSessionAction.bind(null, workout.id, {})}
                    pendingLabel="…"
                    size="icon"
                    variant="ghost"
                    aria-label={t("startNamed", { name: workout.name })}
                  >
                    <Play aria-hidden="true" />
                  </ActionButton>
                )}
              </li>
            ))}
          <li className="flex flex-wrap gap-1 px-2 py-2">
            <Button asChild variant="ghost" size="sm">
              <Link href={newWorkoutUrl()}>
                <Plus aria-hidden="true" />
                {t("manage.newWorkout")}
              </Link>
            </Button>
            {active ? null : (
              <ActionButton
                action={startFreeSessionAction}
                pendingLabel={t("starting")}
                variant="ghost"
                size="sm"
              >
                <Play aria-hidden="true" />
                {t("manage.free")}
              </ActionButton>
            )}
          </li>
        </ul>
      </section>
    </>
  );
}
