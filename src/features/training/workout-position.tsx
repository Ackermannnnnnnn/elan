"use client";

import { useTransition } from "react";
import { moveWorkoutExerciseToAction } from "./actions";
import { PositionSelect } from "./position-select";

/** « Position » d'un exercice dans la séance type (enregistré tout de suite). */
export function WorkoutPosition({
  itemId,
  name,
  index,
  names,
}: {
  itemId: string;
  name: string;
  index: number;
  names: readonly string[];
}) {
  const [pending, startTransition] = useTransition();
  return (
    <PositionSelect
      name={name}
      index={index}
      names={names}
      disabled={pending}
      onChange={(position) =>
        startTransition(async () => {
          await moveWorkoutExerciseToAction(itemId, position);
        })
      }
    />
  );
}
