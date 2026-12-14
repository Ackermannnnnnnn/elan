import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ActionButton } from "@/components/forms/action-button";
import { DataError } from "@/data/client";
import { getTrainingSettings, listExercises, listReplacements } from "@/data/training";
import type { Muscle } from "@/domain/exercise-catalog";
import { ExerciseBrowser, readBrowserSearch } from "@/features/training/exercise-browser";
import { replaceExerciseAction } from "@/features/training/actions";
import { replaceUrl, workoutUrl } from "@/features/training/urls";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Training.replacePage");
  return { title: t("title") };
}

/**
 * Remplacer un exercice de la séance type : quelques suggestions, puis toute
 * la bibliothèque ouverte sur le même muscle (un geste pour en changer).
 */
export default async function ReplacePage({
  params,
  searchParams,
}: PageProps<"/training/replace/[itemId]">) {
  const { itemId } = await params;
  const query = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(itemId)) notFound();

  let found;
  try {
    found = await listReplacements(itemId, {});
  } catch (error) {
    if (error instanceof DataError && error.key === "itemNotFound") notFound();
    throw error;
  }
  const { current, item, options } = found;
  const [t, tTraining, tOptions, all, settings] = await Promise.all([
    getTranslations("Training.replacePage"),
    getTranslations("Training"),
    getTranslations("Options"),
    listExercises(),
    getTrainingSettings(),
  ]);
  const suggestions = options.slice(0, 4);

  return (
    <>
      <Link
        href={workoutUrl(item.workout_id)}
        className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {tTraining("backToWorkout")}
      </Link>
      <h1 className="mb-4 font-condensed text-[1.75rem] leading-tight font-extrabold">
        {t("heading", { name: current.name })}
      </h1>

      {suggestions.length > 0 ? (
        <section aria-labelledby="suggestions-title" className="mb-6">
          <h2 id="suggestions-title" className="mb-2 text-base font-bold">
            {tTraining("swapPage.suggestions")}
          </h2>
          <ul className="overflow-hidden rounded-card bg-surface">
            {suggestions.map((exercise) => (
              <li
                key={exercise.id}
                className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 first:border-t-0"
              >
                <div className="min-w-0">
                  <p className="leading-snug font-semibold">{exercise.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {exercise.equipment.length === 0
                      ? tTraining("bodyweight")
                      : exercise.equipment
                          .map((equipment) => tOptions(`equipment.${equipment}` as never))
                          .join(", ")}
                  </p>
                </div>
                <ActionButton
                  action={replaceExerciseAction.bind(null, item.id, exercise.id, false)}
                  pendingLabel={t("replacing")}
                  size="sm"
                  className="shrink-0"
                  aria-label={t("chooseLabel", { name: exercise.name })}
                >
                  {t("choose")}
                </ActionButton>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="library-title">
        <h2 id="library-title" className="mb-2 text-base font-bold">
          {tTraining("swapPage.libraryTitle")}
        </h2>
        <ExerciseBrowser
          exercises={all}
          settings={settings}
          search={readBrowserSearch(query, current.primary_muscle as Muscle)}
          path={replaceUrl(itemId)}
          addTo={{ kind: "replace", targetId: item.id, existing: [current.id] }}
        />
      </section>

      <p className="mt-6 text-sm text-muted-foreground">{t("pain")}</p>
    </>
  );
}
