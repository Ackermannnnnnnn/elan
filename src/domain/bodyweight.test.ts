import { describe, expect, it } from "vitest";
import { EXERCISE_CATALOG } from "./exercise-catalog";
import { BODYWEIGHT_SLUGS, isBodyweightExercise, startsWeighted } from "./bodyweight";

describe("poids du corps", () => {
  it("ne cite que des exercices du catalogue", () => {
    const slugs = new Set(EXERCISE_CATALOG.map((exercise) => exercise.slug));
    for (const slug of BODYWEIGHT_SLUGS) expect(slugs.has(slug), slug).toBe(true);
  });

  it("reconnaît les dips et les tractions, pas le développé couché", () => {
    const shared = (slug: string) => ({ slug, owner_id: null, equipment: [] });
    expect(isBodyweightExercise(shared("dips"))).toBe(true);
    expect(isBodyweightExercise(shared("tractions"))).toBe(true);
    expect(isBodyweightExercise(shared("developpe-couche-barre"))).toBe(false);
  });

  it("traite un exercice personnel sans matériel comme au poids du corps", () => {
    expect(isBodyweightExercise({ slug: null, owner_id: "u", equipment: [] })).toBe(true);
    expect(isBodyweightExercise({ slug: null, owner_id: "u", equipment: ["dumbbells"] })).toBe(
      false,
    );
  });

  it("coche « Lesté » seulement si une charge a déjà été notée", () => {
    expect(startsWeighted([])).toBe(false);
    expect(startsWeighted([null, 0, undefined])).toBe(false);
    expect(startsWeighted([null, 10])).toBe(true);
  });
});
