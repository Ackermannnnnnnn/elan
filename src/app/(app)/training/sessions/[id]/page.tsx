import {
  ArrowLeftRight,
  ArrowLeft,
  Check,
  ChevronDown,
  MoreHorizontal,
  Clock,
  Link2,
  Minus,
  Pause,
  Play,
  Plus,
  StickyNote,
  Unlink,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ActionButton } from "@/components/forms/action-button";
import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Stat, StatGrid } from "@/components/ui/stat";
import { ROUTES } from "@/config/routes";
import { getSession, sessionSeconds } from "@/data/training";
import { type LoggedSet, liftedLoad, summarizeSets } from "@/domain/progression";
import { type PlanItem, proposedValues, supersetLabels } from "@/domain/session-flow";
import { RestAlertHint } from "@/features/notifications/rest-alert-hint";
import {
  addSetAction,
  finishSessionAction,
  logSetAction,
  moveSessionExerciseAction,
  pauseSessionAction,
  removeLastSetAction,
  removeSessionExerciseAction,
  resumeSessionAction,
  setSessionNoteAction,
  setSessionRestAction,
  setSessionSupersetAction,
} from "@/features/training/actions";
import { DiscardSessionButton, FinishForm, NoteForm } from "@/features/training/session-controls";
import { ElapsedTime, KeepScreenOn, SessionPlanSync, SetRow } from "@/features/training/session-ui";
import { LoadColumnLabel } from "@/features/training/load-mode";
import { MaybeBodyweight } from "@/features/training/maybe-bodyweight";
import { SaveSessionPanel } from "@/features/training/save-session";
import { isBodyweightExercise, startsWeighted } from "@/domain/bodyweight";
import { MoveButtons, ReorderableSessionList } from "@/features/training/session-reorder";
import { demoFor } from "@/features/training/demo";
import { MovementDemo } from "@/features/training/movement-demo";
import { RestPicker } from "@/features/training/rest-picker";
import { addToSessionUrl, exerciseUrl, swapUrl } from "@/features/training/urls";
import { cn } from "@/lib/utils";

export async function generateMetadata({
  params,
}: PageProps<"/training/sessions/[id]">): Promise<Metadata> {
  const { id } = await params;
  const view = /^[0-9a-f-]{36}$/i.test(id) ? await getSession(id) : null;
  const t = await getTranslations("Training");
  return { title: view?.session.name ?? t("title") };
}

const decimal = (value: number | null) => (value === null ? "" : String(value).replace(".", ","));

export default async function SessionPage({ params }: PageProps<"/training/sessions/[id]">) {
  const { id } = await params;
  const view = /^[0-9a-f-]{36}$/i.test(id) ? await getSession(id) : null;
  if (!view) notFound();
  const { session, exercises } = view;
  const [t, tSession, format] = await Promise.all([
    getTranslations("Training"),
    getTranslations("Training.session"),
    getFormatter(),
  ]);
  const number = (value: number, digits = 1) =>
    format.number(value, { maximumFractionDigits: digits });
  const done = session.status === "completed";
  const paused = session.status === "paused";
  const count = exercises.length;
  // Plan actuel de la séance (ordre, séries faites) : le minuteur en déduit
  // la prochaine série, sans jamais proposer un exercice déjà terminé.
  const plan: PlanItem[] = exercises.map((entry, index) => ({
    id: entry.item.id,
    name: entry.exercise.name,
    supersetWithNext: entry.item.superset_with_next && index < count - 1,
    restSeconds: entry.target.rest_seconds,
    sets: entry.sets.map((set) => ({ setNumber: set.set_number, done: Boolean(set.completed_at) })),
  }));
  const labels = supersetLabels(plan);

  // « kg / bras » pour les exercices aux haltères (un dans chaque main).
  const kg = (perHand: boolean) => (perHand ? tSession("kgPerHand") : "kg");
  const describe = (sets: readonly LoggedSet[], timed: boolean, perHand: boolean) =>
    sets
      .filter((set) => set.reps !== null)
      .map((set) =>
        timed
          ? tSession("setTimed", { seconds: set.reps ?? 0 })
          : set.weightKg
            ? tSession("setWeighted", {
                weight: number(set.weightKg),
                unit: kg(perHand),
                reps: set.reps ?? 0,
              })
            : tSession("setBodyweight", { reps: set.reps ?? 0 }),
      )
      .join(" · ");

  if (done) {
    // Volume : charge réellement soulevée (deux haltères = deux fois la charge saisie).
    const all = exercises.flatMap((item) =>
      item.sets.map((set) => ({
        weightKg: liftedLoad(set.weight_kg, item.exercise.load_basis),
        reps: set.reps,
      })),
    );
    const totals = summarizeSets(all);
    return (
      <>
        <Link
          href={ROUTES.trainingHistory}
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t("history.title")}
        </Link>
        <PageHeader
          title={session.name}
          lead={format.dateTime(new Date(`${session.scheduled_on}T12:00:00Z`), {
            weekday: "long",
            day: "numeric",
            month: "long",
            timeZone: "UTC",
          })}
        />
        <StatGrid className="mb-5">
          <Stat
            label={tSession("duration")}
            value={t("history.minutes", { count: Math.round(sessionSeconds(session) / 60) })}
          />
          <Stat label={tSession("setsDone")} value={String(all.length)} />
          <Stat label={tSession("volume")} value={`${number(totals.volumeKg, 0)} kg`} />
          <Stat
            label={tSession("effortShort")}
            value={session.perceived_effort ? `${session.perceived_effort} / 10` : "–"}
          />
        </StatGrid>
        <div className="flex flex-col gap-4">
          {exercises.map((item) => {
            const now = summarizeSets(
              item.sets.map((set) => ({ weightKg: set.weight_kg, reps: set.reps })),
            );
            const before = summarizeSets(item.previous);
            const delta =
              now.bestOneRepMax !== null && before.bestOneRepMax !== null
                ? Math.round((now.bestOneRepMax - before.bestOneRepMax) * 10) / 10
                : null;
            return (
              <Card key={item.item.id}>
                <h2 className="text-lg font-semibold">
                  <Link
                    href={exerciseUrl(item.exercise.id)}
                    className="underline-offset-4 hover:underline"
                  >
                    {item.exercise.name}
                  </Link>
                </h2>
                <p className="mt-1 tabular-nums">
                  {describe(
                    item.sets.map((set) => ({ weightKg: set.weight_kg, reps: set.reps })),
                    item.exercise.is_timed,
                    item.exercise.load_basis === "per_hand",
                  ) || tSession("noSet")}
                </p>
                {item.previous.length > 0 ? (
                  <p className="mt-1 text-sm text-muted-foreground tabular-nums">
                    {tSession("previous", {
                      sets: describe(
                        item.previous,
                        item.exercise.is_timed,
                        item.exercise.load_basis === "per_hand",
                      ),
                    })}
                  </p>
                ) : null}
                {delta !== null ? (
                  <p className="mt-1 text-sm font-medium tabular-nums">
                    {delta > 0
                      ? tSession("better", {
                          value: number(delta),
                          unit: kg(item.exercise.load_basis === "per_hand"),
                        })
                      : delta < 0
                        ? tSession("worse", {
                            value: number(-delta),
                            unit: kg(item.exercise.load_basis === "per_hand"),
                          })
                        : tSession("same")}
                  </p>
                ) : null}
              </Card>
            );
          })}
        </div>
      </>
    );
  }

  // L'exercice en cours : le premier, dans l'ordre, qui a encore des séries.
  // Lui seul est ouvert ; les autres tiennent sur une ligne (on les ouvre d'un geste).
  const currentIndex = exercises.findIndex((entry) => entry.sets.some((set) => !set.completed_at));

  return (
    <>
      {/* En-tête compact : retour, nom, chrono, pause. */}
      <div className="sticky top-0 z-20 -mx-4 mb-3 flex items-center gap-2 bg-background/95 px-2 py-2 backdrop-blur sm:-mx-6 sm:px-4 lg:static lg:mx-0 lg:px-0">
        <Button asChild variant="ghost" size="icon" className="shrink-0">
          <Link href={ROUTES.training} aria-label={t("title")}>
            <ArrowLeft aria-hidden="true" />
          </Link>
        </Button>
        <h1 className="min-w-0 flex-1 truncate font-condensed text-2xl font-extrabold">
          {session.name}
        </h1>
        <span
          className="font-condensed text-2xl font-bold tabular-nums"
          aria-label={tSession("elapsed")}
        >
          {session.started_at ? (
            <ElapsedTime
              startedAt={session.started_at}
              pausedSeconds={session.paused_seconds}
              pausedAt={paused ? session.paused_at : null}
            />
          ) : null}
        </span>
        {paused ? (
          <ActionButton
            action={resumeSessionAction.bind(null, session.id)}
            pendingLabel="…"
            size="icon"
            aria-label={tSession("resume")}
          >
            <Play aria-hidden="true" />
          </ActionButton>
        ) : (
          <ActionButton
            action={pauseSessionAction.bind(null, session.id)}
            pendingLabel="…"
            variant="ghost"
            size="icon"
            aria-label={tSession("pause")}
          >
            <Pause aria-hidden="true" />
          </ActionButton>
        )}
      </div>
      {paused ? (
        <Alert variant="info" className="mb-4">
          {tSession("pausedShort")}
        </Alert>
      ) : null}

      <KeepScreenOn active={!paused} />
      <SessionPlanSync sessionId={session.id} plan={plan} />
      <RestAlertHint />
      <div>
        {exercises.length === 0 ? (
          <p className="mb-4 rounded-card bg-surface p-4 text-muted-foreground">
            {tSession("emptySession")}
          </p>
        ) : null}
        <ReorderableSessionList
          items={exercises.map((entry, index) => {
            const { item, exercise, target, suggestion } = entry;
            const timed = exercise.is_timed;
            const perHand = exercise.load_basis === "per_hand";
            const bodyweight = !timed && isBodyweightExercise(exercise);
            const label = labels[index];
            const linkedToNext = Boolean(label) && item.superset_with_next && index < count - 1;
            const remaining = entry.sets.filter((set) => !set.completed_at).length;
            const doneCount = entry.sets.length - remaining;
            const complete = entry.sets.length > 0 && remaining === 0;
            const target_ = suggestion
              ? { weightKg: suggestion.weightKg ?? null, reps: suggestion.reps }
              : null;
            const nextExercise = exercises[index + 1]?.exercise.name ?? null;
            // Objectif du jour, seulement quand il y a un historique (pas de conseil générique).
            const goal =
              suggestion && suggestion.reason !== "first"
                ? suggestion.reason === "harderVariant"
                  ? tSession("suggestHarder")
                  : suggestion.weightKg
                    ? tSession("goalWeighted", {
                        weight: number(suggestion.weightKg),
                        unit: kg(perHand),
                        reps: suggestion.reps,
                      })
                    : tSession(timed ? "goalSeconds" : "goalReps", { reps: suggestion.reps })
                : null;
            const range = timed
              ? tSession("targetSeconds", {
                  sets: entry.sets.length,
                  min: target.rep_min,
                  max: target.rep_max,
                })
              : tSession("targetReps", {
                  sets: entry.sets.length,
                  min: target.rep_min,
                  max: target.rep_max,
                });
            return {
              id: item.id,
              name: exercise.name,
              className: cn(linkedToNext ? "mb-0" : "mb-2"),
              node: (
                <>
                  <details
                    open={index === currentIndex}
                    className={cn(
                      "group rounded-card bg-surface",
                      label && "border-l-4 border-l-primary",
                      index === currentIndex && "ring-2 ring-primary/70",
                    )}
                  >
                    <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-10 shrink-0 items-center justify-center rounded-full font-condensed text-sm font-bold tabular-nums",
                          complete
                            ? "bg-success text-primary-foreground"
                            : doneCount > 0
                              ? "bg-primary-soft text-primary-soft-foreground"
                              : "bg-surface-muted text-muted-foreground",
                        )}
                      >
                        {complete ? (
                          <Check className="size-5" strokeWidth={3} />
                        ) : (
                          `${doneCount}/${entry.sets.length}`
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            "block leading-snug font-semibold",
                            complete && "text-muted-foreground",
                          )}
                        >
                          {label ? (
                            <span className="mr-1.5 rounded-sm bg-primary px-1 text-xs font-bold text-primary-foreground">
                              {label}
                            </span>
                          ) : null}
                          {exercise.name}
                        </span>
                        <span className="block text-sm text-muted-foreground tabular-nums">
                          {range}
                          {entry.replaced
                            ? ` · ${tSession("replacing", { name: entry.replaced.name })}`
                            : ""}
                        </span>
                        <span className="sr-only">
                          {complete
                            ? tSession("exerciseDone", { count: doneCount })
                            : tSession("progress", { done: doneCount, total: entry.sets.length })}
                        </span>
                      </span>
                      <ChevronDown
                        aria-hidden="true"
                        className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                      />
                    </summary>

                    <div className="px-3 pb-3 sm:px-4">
                      {entry.previous.length > 0 || goal ? (
                        <p className="mb-2 px-1 text-sm tabular-nums">
                          {goal ? <span className="block font-semibold">{goal}</span> : null}
                          {entry.previous.length > 0 ? (
                            <span className="block text-muted-foreground">
                              {tSession("previous", {
                                sets: describe(entry.previous, timed, perHand),
                              })}
                            </span>
                          ) : null}
                        </p>
                      ) : null}
                      {entry.lastNote && entry.lastNote !== item.note ? (
                        <p className="mb-2 flex items-start gap-1.5 rounded-control bg-warning-soft px-3 py-2 text-sm">
                          <StickyNote aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                          <span>{tSession("lastNote", { note: entry.lastNote })}</span>
                        </p>
                      ) : null}

                      <MaybeBodyweight
                        enabled={bodyweight}
                        exerciseId={exercise.id}
                        name={exercise.name}
                        defaultWeighted={startsWeighted([
                          ...entry.sets.map((set) => set.weight_kg),
                          ...entry.previous.map((set) => set.weightKg),
                        ])}
                      >
                        {entry.sets.length > 0 ? (
                          <div className="grid grid-cols-[2rem_1fr_1fr_auto] gap-2 px-2 text-xs font-semibold text-muted-foreground">
                            <span>{tSession("set")}</span>
                            <LoadColumnLabel
                              fallback={perHand ? tSession("weightPerHand") : tSession("weight")}
                            />
                            <span>{timed ? tSession("seconds") : tSession("reps")}</span>
                            <span className="w-11" />
                          </div>
                        ) : (
                          <p className="px-1 text-sm text-muted-foreground">
                            {tSession("stopped")}
                          </p>
                        )}
                        <div className="flex flex-col">
                          {entry.sets.map((set) => {
                            const values = proposedValues(
                              entry.sets.map((other) => ({
                                setNumber: other.set_number,
                                done: Boolean(other.completed_at),
                                weightKg: other.weight_kg,
                                reps: other.reps,
                              })),
                              set.set_number,
                              target_,
                            );
                            return (
                              <SetRow
                                key={set.id}
                                setId={set.id}
                                setNumber={set.set_number}
                                timed={timed}
                                perHand={perHand}
                                done={Boolean(set.completed_at)}
                                initial={{
                                  weightKg: decimal(set.weight_kg),
                                  reps: set.reps === null ? "" : String(set.reps),
                                }}
                                proposed={{
                                  weightKg: values?.weightKg ? decimal(values.weightKg) : "",
                                  reps: values?.reps ? String(values.reps) : "",
                                }}
                                sessionId={session.id}
                                itemId={item.id}
                                disabled={paused}
                                action={logSetAction.bind(null, set.id)}
                              />
                            );
                          })}
                        </div>
                      </MaybeBodyweight>

                      {/* Les gestes fréquents, sur une ligne. Le reste est dans « Plus ». */}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <ActionButton
                          action={addSetAction.bind(null, session.id, exercise.id)}
                          pendingLabel="…"
                          variant="secondary"
                          size="sm"
                          disabled={paused}
                        >
                          <Plus aria-hidden="true" />
                          {tSession("addSetShort")}
                        </ActionButton>
                        <RestPicker
                          seconds={target.rest_seconds}
                          exerciseName={exercise.name}
                          action={setSessionRestAction.bind(null, item.id)}
                          overrideKey={item.id}
                        />
                        <Button asChild variant="secondary" size="sm">
                          <Link
                            href={swapUrl(session.id, item.id)}
                            aria-label={tSession("swapLabel", { name: exercise.name })}
                          >
                            <ArrowLeftRight aria-hidden="true" />
                            {tSession("swap")}
                          </Link>
                        </Button>
                      </div>

                      <details className="group/more mt-2">
                        <summary className="inline-flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-control px-2 text-sm font-semibold text-muted-foreground hover:bg-surface-muted [&::-webkit-details-marker]:hidden">
                          <MoreHorizontal aria-hidden="true" className="size-4" />
                          {tSession("more")}
                          {item.note ? (
                            <StickyNote aria-hidden="true" className="size-3.5 text-warning" />
                          ) : null}
                        </summary>
                        <div className="mt-2 flex flex-col gap-3 rounded-control bg-surface-muted p-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <MoveButtons itemId={item.id} name={exercise.name} />
                            {index < count - 1 && remaining > 0 ? (
                              <ActionButton
                                action={moveSessionExerciseAction.bind(null, item.id, "last")}
                                pendingLabel="…"
                                variant="ghost"
                                size="sm"
                              >
                                <Clock aria-hidden="true" />
                                {tSession("later")}
                              </ActionButton>
                            ) : null}
                            {index < count - 1 ? (
                              <ActionButton
                                action={setSessionSupersetAction.bind(
                                  null,
                                  item.id,
                                  !item.superset_with_next,
                                )}
                                pendingLabel="…"
                                variant="ghost"
                                size="sm"
                                aria-label={
                                  item.superset_with_next
                                    ? tSession("unlink")
                                    : tSession("link", { name: nextExercise ?? "" })
                                }
                              >
                                {item.superset_with_next ? (
                                  <Unlink aria-hidden="true" />
                                ) : (
                                  <Link2 aria-hidden="true" />
                                )}
                                {item.superset_with_next
                                  ? tSession("unlink")
                                  : tSession("linkShort")}
                              </ActionButton>
                            ) : null}
                            {remaining > 0 ? (
                              <ActionButton
                                action={removeLastSetAction.bind(null, session.id, exercise.id)}
                                pendingLabel="…"
                                variant="ghost"
                                size="sm"
                                disabled={paused}
                              >
                                <Minus aria-hidden="true" />
                                {tSession("removeSet")}
                              </ActionButton>
                            ) : null}
                            {remaining > 0 || doneCount === 0 ? (
                              <ActionButton
                                action={removeSessionExerciseAction.bind(null, item.id)}
                                pendingLabel="…"
                                variant="ghost"
                                size="sm"
                              >
                                {doneCount > 0
                                  ? tSession("stopExercise")
                                  : tSession("skipExercise")}
                              </ActionButton>
                            ) : null}
                            <Button asChild variant="ghost" size="sm">
                              <Link href={exerciseUrl(exercise.id)}>{tSession("history")}</Link>
                            </Button>
                          </div>
                          <MovementDemo {...demoFor(exercise)} />
                          <NoteForm
                            key={item.note ?? ""}
                            idPrefix={item.id}
                            defaultNote={item.note ?? ""}
                            action={setSessionNoteAction.bind(null, item.id)}
                          />
                        </div>
                      </details>
                    </div>
                  </details>
                  {linkedToNext ? (
                    <p
                      aria-hidden="true"
                      className="flex items-center gap-2 py-1 pl-5 text-xs font-semibold text-primary"
                    >
                      <Link2 className="size-3.5" />
                      {tSession("chained")}
                    </p>
                  ) : null}
                </>
              ),
            };
          })}
        />
        <Button asChild variant="ghost" className="mt-1">
          <Link href={addToSessionUrl(session.id)}>
            <Plus aria-hidden="true" />
            {tSession("addExercise")}
          </Link>
        </Button>
      </div>

      <div className="mt-6">
        <SaveSessionPanel
          sessionId={session.id}
          workout={session.workout_id ? { id: session.workout_id, name: session.name } : null}
          sessionName={session.name}
        />
      </div>

      <section id="finish" className="mt-3 scroll-mt-16 rounded-card bg-surface p-4 sm:p-5">
        <h2 className="mb-3 text-lg font-bold">{tSession("finishTitle")}</h2>
        <FinishForm sessionId={session.id} action={finishSessionAction.bind(null, session.id)} />
      </section>
      <div className="mt-4">
        <DiscardSessionButton id={session.id} />
      </div>
    </>
  );
}
