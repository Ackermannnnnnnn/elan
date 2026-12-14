import type { ReactNode } from "react";
import { BodyweightLoad } from "./load-mode";

/** Case « Lesté » autour des séries, seulement pour un exercice au poids du corps. */
export function MaybeBodyweight({
  enabled,
  exerciseId,
  name,
  defaultWeighted,
  children,
}: {
  enabled: boolean;
  exerciseId: string;
  name: string;
  defaultWeighted: boolean;
  children: ReactNode;
}) {
  if (!enabled) return <>{children}</>;
  return (
    <BodyweightLoad exerciseId={exerciseId} name={name} defaultWeighted={defaultWeighted}>
      {children}
    </BodyweightLoad>
  );
}
