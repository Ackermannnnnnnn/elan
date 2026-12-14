import { Check, ChevronRight, Plus, Search, TriangleAlert } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ActionButton } from "@/components/forms/action-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type Exercise, type TrainingSettings, toLibraryExercise } from "@/data/training";
import { type Equipment, MUSCLES, type Muscle } from "@/domain/exercise-catalog";
import { aliasesFor } from "@/domain/exercise-aliases";
import { filterExercises } from "@/domain/exercise-search";
import { availableEquipment, suitsLevel } from "@/domain/training-program";
import {
  addSessionExerciseAction,
  addWorkoutExerciseAction,
  replaceExerciseAction,
  swapSessionExerciseAction,
} from "./actions";
import { demoFor } from "./demo";
import { MovementDemo } from "./movement-demo";
import { exerciseUrl } from "./urls";
import { cn } from "@/lib/utils";

export type BrowserSearch = { q: string; muscle: Muscle | null; mine: boolean };

/**
 * Lit les filtres de l'URL (?q=…&muscle=…&materiel=1) sans faire confiance à
 * leur contenu. `defaultMuscle` s'applique quand l'URL ne dit rien du muscle
 * (page « Changer » : le muscle de l'exercice remplacé) ; `muscle=` vide = tous.
 */
export function readBrowserSearch(
  search: Record<string, string | string[] | undefined>,
  defaultMuscle: Muscle | null = null,
): BrowserSearch {
  const q = typeof search.q === "string" ? search.q.slice(0, 80) : "";
  const muscle =
    search.muscle === undefined
      ? defaultMuscle
      : (MUSCLES.find((value) => value === search.muscle) ?? null);
  return { q, muscle, mine: search.materiel === "1" };
}

/**
 * Bibliothèque d'exercices filtrable. Avec `addTo`, chaque exercice peut être
 * ajouté à la séance indiquée ; sinon il mène à sa fiche.
 * Les exercices sont affichés tels quels, avec un avertissement (zone sensible,
 * niveau, matériel) plutôt qu'un filtrage : c'est l'utilisateur qui compose.
 */
export async function ExerciseBrowser({
  exercises,
  settings,
  search,
  path,
  addTo,
  keep = {},
}: {
  exercises: readonly Exercise[];
  settings: TrainingSettings;
  search: BrowserSearch;
  /** Adresse de la page (le formulaire de filtres y renvoie). */
  path: string;
  /**
   * Choix d'un exercice : l'ajouter à une séance type (`workout`), à la séance
   * en cours (`session`), remplacer un exercice de la séance en cours (`swap`)
   * ou de la séance type (`replace`).
   */
  addTo?: {
    kind: "workout" | "session" | "swap" | "replace";
    targetId: string;
    existing: readonly string[];
    inProgram?: boolean;
  };
  /** Paramètres d'URL à conserver quand on filtre. */
  keep?: Record<string, string>;
}) {
  const t = await getTranslations("Training");
  const tOptions = await getTranslations("Options");
  const available = availableEquipment(settings.location, settings.equipment);
  const results = filterExercises(
    exercises.map((exercise) => ({
      exercise,
      name: exercise.name,
      primary: exercise.primary_muscle as Muscle,
      equipment: exercise.equipment as Equipment[],
      aliases: aliasesFor(exercise.owner_id === null ? exercise.slug : null),
    })),
    { query: search.q, muscle: search.muscle, equipment: search.mine ? available : null },
  );
  const filtered = search.q !== "" || search.mine;
  // Les filtres gardent le contexte de la page (portée, bibliothèque ouverte…).
  const hrefWith = (changes: { muscle?: Muscle | null; q?: string; mine?: boolean }) => {
    const next = { ...search, ...changes };
    const params = new URLSearchParams(keep);
    if (next.q) params.set("q", next.q);
    // Muscle toujours écrit : vide = « Tous », même si la page a un muscle par défaut.
    params.set("muscle", next.muscle ?? "");
    if (next.mine) params.set("materiel", "1");
    return `${path}?${params.toString()}`;
  };
  // Le muscle choisi passe en tête : visible sans faire défiler la rangée.
  const chips: { key: string; label: string; muscle: Muscle | null }[] = [
    { key: "all", label: t("browser.allMuscles"), muscle: null },
    ...MUSCLES.map((muscle) => ({ key: muscle, label: t(`muscle.${muscle}`), muscle })),
  ].sort((a, b) => Number(b.muscle === search.muscle) - Number(a.muscle === search.muscle));

  const pickAction = (exerciseId: string) => {
    if (!addTo) return null;
    switch (addTo.kind) {
      case "workout":
        return addWorkoutExerciseAction.bind(null, addTo.targetId, exerciseId);
      case "session":
        return addSessionExerciseAction.bind(null, addTo.targetId, exerciseId);
      case "swap":
        return swapSessionExerciseAction.bind(
          null,
          addTo.targetId,
          exerciseId,
          addTo.inProgram ?? false,
        );
      case "replace":
        return replaceExerciseAction.bind(null, addTo.targetId, exerciseId, false);
    }
  };
  const picks = addTo?.kind === "swap" || addTo?.kind === "replace";

  return (
    <div className="flex flex-col gap-3">
      <nav
        aria-label={t("browser.muscle")}
        className="-mx-4 flex [scrollbar-width:none] gap-1.5 overflow-x-auto px-4 pb-1"
      >
        {chips.map((chip) => {
          const on = chip.muscle === search.muscle;
          return (
            <Link
              key={chip.key}
              href={hrefWith({ muscle: chip.muscle })}
              scroll={false}
              aria-current={on ? "true" : undefined}
              className={cn(
                "inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap transition-colors",
                on
                  ? "border-ink bg-ink text-ink-foreground"
                  : "border-border-strong bg-surface text-foreground hover:border-foreground/40",
              )}
            >
              {chip.label}
            </Link>
          );
        })}
      </nav>

      {/* Clé = filtres de l'URL : les champs se réinitialisent après « Effacer ». */}
      <Form
        key={`${search.q}|${search.muscle ?? ""}|${search.mine}`}
        action={path}
        // Filtrer ne ramène pas en haut de la page : on reste au même endroit.
        scroll={false}
        className="flex flex-col gap-2"
        role="search"
      >
        {Object.entries(keep).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <input type="hidden" name="muscle" value={search.muscle ?? ""} />
        <div className="flex gap-2">
          <Label htmlFor="exercise-q" className="sr-only">
            {t("browser.search")}
          </Label>
          <Input
            id="exercise-q"
            name="q"
            type="search"
            defaultValue={search.q}
            placeholder={t("browser.searchPlaceholder")}
            maxLength={80}
            className="flex-1"
          />
          <Button type="submit" variant="secondary" size="icon" aria-label={t("browser.filter")}>
            <Search aria-hidden="true" />
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="materiel"
              value="1"
              defaultChecked={search.mine}
              className="size-5 accent-primary"
            />
            {t("browser.mine")}
          </label>
          {filtered ? (
            <Link
              href={hrefWith({ q: "", mine: false })}
              scroll={false}
              className="text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline"
            >
              {t("browser.reset")}
            </Link>
          ) : null}
        </div>
      </Form>

      <p role="status" className="text-sm font-semibold text-muted-foreground">
        {t("browser.results", { count: results.length })}
      </p>

      {results.length === 0 ? (
        <p className="text-muted-foreground">{t("browser.noResults")}</p>
      ) : (
        <ul className="overflow-hidden rounded-card bg-surface">
          {results.map(({ exercise }) => {
            const own = exercise.owner_id !== null;
            const cautions = exercise.caution_areas.filter((area) =>
              settings.limitations.includes(area as never),
            );
            const level = exercise.difficulty;
            const tooHard = !own && !suitsLevel(toLibraryExercise(exercise), settings.level);
            const missingEquipment = !exercise.equipment.every((item) =>
              available.includes(item as Equipment),
            );
            const inWorkout = addTo?.existing.includes(exercise.id) ?? false;
            const action = pickAction(exercise.id);
            const warnings = [
              cautions.length > 0
                ? t("browser.cautionWarning", {
                    areas: cautions.map((area) => t(`area.${area}` as never)).join(", "),
                  })
                : null,
              tooHard
                ? t("browser.levelWarning", {
                    level: tOptions(`trainingLevel.${level}`).toLowerCase(),
                  })
                : null,
              missingEquipment ? t("browser.equipmentWarning") : null,
            ].filter((warning): warning is string => warning !== null);
            return (
              <li key={exercise.id} className="border-t border-border px-4 py-3 first:border-t-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="leading-snug font-semibold">
                      <Link
                        href={exerciseUrl(exercise.id)}
                        className="underline-offset-4 hover:underline"
                      >
                        {exercise.name}
                      </Link>
                      {own ? (
                        <Badge variant="primary" className="ml-1.5 align-middle">
                          {t("browser.own")}
                        </Badge>
                      ) : null}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {t(`muscle.${exercise.primary_muscle}`)}
                      {" · "}
                      {exercise.equipment.length === 0
                        ? t("bodyweight")
                        : exercise.equipment
                            .map((item) => tOptions(`equipment.${item}` as never))
                            .join(", ")}
                    </p>
                    {warnings.length > 0 ? (
                      <p className="mt-1 flex items-start gap-1.5 text-sm text-warning">
                        <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                        {warnings.join(" · ")}
                      </p>
                    ) : null}
                  </div>
                  {addTo && action ? (
                    inWorkout ? (
                      <span className="inline-flex h-9 shrink-0 items-center gap-1.5 text-sm font-semibold text-muted-foreground">
                        <Check aria-hidden="true" className="size-4" />
                        {addTo.kind === "workout" ? t("browser.added") : t("browser.inSession")}
                      </span>
                    ) : (
                      <ActionButton
                        action={action}
                        pendingLabel={t("browser.adding")}
                        size="sm"
                        variant={picks ? "primary" : "secondary"}
                        className="shrink-0"
                        aria-label={
                          picks
                            ? t("browser.pickLabel", { name: exercise.name })
                            : addTo.kind === "session"
                              ? t("browser.addToSessionLabel", { name: exercise.name })
                              : t("browser.addLabel", { name: exercise.name })
                        }
                      >
                        {picks ? null : <Plus aria-hidden="true" />}
                        {picks ? t("browser.pick") : t("browser.add")}
                      </ActionButton>
                    )
                  ) : (
                    <Button asChild variant="ghost" size="icon" className="shrink-0">
                      <Link href={exerciseUrl(exercise.id)} aria-label={t("browser.details")}>
                        <ChevronRight aria-hidden="true" />
                      </Link>
                    </Button>
                  )}
                </div>
                <MovementDemo {...demoFor(exercise)} className="mt-1" />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
