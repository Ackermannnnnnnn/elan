import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ActionButton } from "@/components/forms/action-button";
import { SegmentedLinks } from "@/components/ui/segmented-links";
import { DataError } from "@/data/client";
import type { Muscle } from "@/domain/exercise-catalog";
import { getTrainingSettings, listExercises, listSessionAlternatives } from "@/data/training";
import { swapSessionExerciseAction } from "@/features/training/actions";
import { ExerciseBrowser, readBrowserSearch } from "@/features/training/exercise-browser";
import { sessionUrl } from "@/features/training/urls";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Training.swapPage");
  return { title: t("title") };
}

const flag = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) === "1";

/**
 * Changer un exercice pendant la séance (machine prise, douleur, matériel
 * absent) : quelques suggestions du moteur, puis toute la bibliothèque,
 * ouverte sur le même muscle, avec un geste pour passer à un autre muscle.
 */
export default async function SwapPage({
  params,
  searchParams,
}: PageProps<"/training/sessions/[id]/swap/[itemId]">) {
  const { id, itemId } = await params;
  const query = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(itemId) || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const inProgram = flag(query.programme);

  let found;
  try {
    found = await listSessionAlternatives(itemId, {});
  } catch (error) {
    if (error instanceof DataError && error.key === "itemNotFound") notFound();
    // Séance terminée entre-temps : retour à son bilan.
    if (error instanceof DataError && error.key === "sessionNotOpen") redirect(sessionUrl(id));
    throw error;
  }
  const { current, sessionId, workoutId, options } = found;
  // Bibliothèque et réglages déjà lus par les suggestions : mis en cache pour la requête.
  const [t, tTraining, tOptions, all, settings] = await Promise.all([
    getTranslations("Training.swapPage"),
    getTranslations("Training"),
    getTranslations("Options"),
    listExercises(),
    getTrainingSettings(),
  ]);
  const suggestions = options.slice(0, 4);

  const base = `${sessionUrl(sessionId)}/swap/${itemId}`;
  const scopeHref = (programme: boolean) => {
    const search = new URLSearchParams();
    for (const key of ["q", "muscle", "materiel"] as const) {
      const value = query[key];
      if (typeof value === "string") search.set(key, value);
    }
    if (programme) search.set("programme", "1");
    const text = search.toString();
    return `${base}${text ? `?${text}` : ""}`;
  };

  return (
    <>
      <Link
        href={sessionUrl(sessionId)}
        className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t("back")}
      </Link>
      <h1 className="mb-4 font-condensed text-[1.75rem] leading-tight font-extrabold">
        {t("heading", { name: current.name })}
      </h1>

      {workoutId ? (
        <SegmentedLinks
          label={t("scopeLabel")}
          className="mb-5"
          fill
          items={[
            { href: scopeHref(false), label: t("thisSession"), current: !inProgram },
            { href: scopeHref(true), label: t("inProgram"), current: inProgram },
          ]}
        />
      ) : null}

      {suggestions.length > 0 ? (
        <section aria-labelledby="suggestions-title" className="mb-6">
          <h2 id="suggestions-title" className="mb-2 text-base font-bold">
            {t("suggestions")}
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
                          .map((item) => tOptions(`equipment.${item}` as never))
                          .join(", ")}
                  </p>
                </div>
                <ActionButton
                  action={swapSessionExerciseAction.bind(null, itemId, exercise.id, inProgram)}
                  pendingLabel={t("choosing")}
                  size="sm"
                  className="shrink-0"
                  aria-label={tTraining("browser.pickLabel", { name: exercise.name })}
                >
                  {tTraining("browser.pick")}
                </ActionButton>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="library-title">
        <h2 id="library-title" className="mb-2 text-base font-bold">
          {t("libraryTitle")}
        </h2>
        <ExerciseBrowser
          exercises={all}
          settings={settings}
          search={readBrowserSearch(query, current.primary_muscle as Muscle)}
          path={base}
          keep={inProgram ? { programme: "1" } : {}}
          addTo={{ kind: "swap", targetId: itemId, existing: [current.id], inProgram }}
        />
      </section>
    </>
  );
}
