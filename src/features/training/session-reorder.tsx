"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  createContext,
  type ReactNode,
  startTransition,
  useContext,
  useOptimistic,
  useState,
} from "react";
import { useFormMessages } from "@/components/forms/use-form-messages";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { moveSessionExerciseAction, moveSessionExerciseToAction } from "./actions";
import { PositionSelect } from "./position-select";
import { type Move, reorder } from "./reorder";

const Order = createContext<{
  order: string[];
  names: Map<string, string>;
  move: (change: Move) => void;
}>({
  order: [],
  names: new Map(),
  move: () => {},
});

/**
 * Liste des exercices de la séance, réordonnable : l'exercice monte ou
 * descend tout de suite à l'écran, l'ordre est enregistré en arrière-plan
 * (une seule requête), puis la page se met à jour (supersets, prochain
 * exercice). Les séries, charges et répétitions ne sont pas touchées.
 */
export function ReorderableSessionList({
  items,
}: {
  items: { id: string; name: string; className?: string; node: ReactNode }[];
}) {
  const messages = useFormMessages();
  const serverOrder = items.map((item) => item.id);
  const [order, applyMove] = useOptimistic(serverOrder, reorder);
  const [error, setError] = useState<string | null>(null);
  const byId = new Map(items.map((item) => [item.id, item]));
  const names = new Map(items.map((item) => [item.id, item.name]));

  const move = (change: Move) => {
    setError(null);
    startTransition(async () => {
      applyMove(change);
      const result =
        "position" in change
          ? await moveSessionExerciseToAction(change.id, change.position)
          : await moveSessionExerciseAction(change.id, change.direction);
      if (!result.ok) setError(result.formError ?? "generic");
    });
  };

  return (
    <Order.Provider value={{ order, names, move }}>
      {error ? (
        <Alert variant="error" className="mb-3">
          {messages.error(error)}
        </Alert>
      ) : null}
      <ol className="flex flex-col">
        {order.map((id) => {
          const item = byId.get(id);
          return item ? (
            <li key={id} className={item.className}>
              {item.node}
            </li>
          ) : null;
        })}
      </ol>
    </Order.Provider>
  );
}

/**
 * Déplacer un exercice : ▲ ▼ pour un pas, et la liste « Position » pour
 * l'envoyer directement n'importe où (du premier au dernier en un geste).
 */
export function MoveButtons({ itemId, name }: { itemId: string; name: string }) {
  const t = useTranslations("Training");
  const { order, names, move } = useContext(Order);
  const index = order.indexOf(itemId);
  return (
    <div className="flex flex-wrap items-center gap-0.5">
      <PositionSelect
        name={name}
        index={index}
        names={order.map((id) => names.get(id) ?? "")}
        onChange={(position) => move({ id: itemId, position })}
      />
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-9 text-muted-foreground"
        disabled={index <= 0}
        onClick={() => move({ id: itemId, direction: -1 })}
        aria-label={t("moveUp", { name })}
        title={t("moveUp", { name })}
      >
        <ArrowUp aria-hidden="true" />
      </Button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-9 text-muted-foreground"
        disabled={index < 0 || index >= order.length - 1}
        onClick={() => move({ id: itemId, direction: 1 })}
        aria-label={t("moveDown", { name })}
        title={t("moveDown", { name })}
      >
        <ArrowDown aria-hidden="true" />
      </Button>
    </div>
  );
}
