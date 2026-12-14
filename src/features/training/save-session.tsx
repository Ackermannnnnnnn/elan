"use client";

import { Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { FormProvider } from "react-hook-form";
import { ActionButton } from "@/components/forms/action-button";
import { TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/submit-button";
import { useActionForm } from "@/components/forms/use-action-form";
import { useFormMessages } from "@/components/forms/use-form-messages";
import { Alert } from "@/components/ui/alert";
import { saveSessionAsWorkoutAction, saveSessionToWorkoutAction } from "./actions";
import { type SaveSessionFormValues, saveSessionSchema } from "./schemas";

/**
 * « Garder ces changements » : la séance du jour (exercices changés, ajoutés,
 * retirés, ordre, séries, repos, supersets) devient la séance type d'origine,
 * ou une nouvelle séance type. Les séries faites aujourd'hui ne bougent pas.
 */
export function SaveSessionPanel({
  sessionId,
  workout,
  sessionName,
}: {
  sessionId: string;
  /** Séance type d'origine (aucune pour une séance libre). */
  workout: { id: string; name: string } | null;
  sessionName: string;
}) {
  const t = useTranslations("Training.saveSession");
  const messages = useFormMessages();
  const { form, onSubmit, pending, formError, succeeded } = useActionForm({
    schema: saveSessionSchema,
    defaultValues: { name: workout ? t("copyName", { name: sessionName }) : sessionName },
    action: (values: SaveSessionFormValues) => saveSessionAsWorkoutAction(sessionId, values),
  });

  return (
    <details className="group rounded-card bg-surface">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-3.5 font-semibold [&::-webkit-details-marker]:hidden">
        <Save aria-hidden="true" className="size-5 text-primary" />
        {t("title")}
      </summary>
      <div className="flex flex-col gap-4 px-4 pb-4">
        <p className="text-sm text-muted-foreground">{t("lead")}</p>
        {workout ? (
          <ActionButton
            action={saveSessionToWorkoutAction.bind(null, sessionId, workout.id)}
            pendingLabel={t("saving")}
            successMessage={t("updated", { name: workout.name })}
            formClassName="flex flex-col gap-2"
          >
            {t("update", { name: workout.name })}
          </ActionButton>
        ) : null}
        <FormProvider {...form}>
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
            <TextField<SaveSessionFormValues>
              name="name"
              label={workout ? t("newNameOther") : t("newName")}
              maxLength={120}
            />
            {formError ? <Alert variant="error">{messages.error(formError)}</Alert> : null}
            <div className="flex flex-wrap items-center gap-3">
              <SubmitButton
                pending={pending}
                pendingLabel={t("saving")}
                variant={workout ? "secondary" : "primary"}
              >
                {t("create")}
              </SubmitButton>
              {succeeded ? (
                <p role="status" className="text-sm font-medium text-success">
                  {t("created")}
                </p>
              ) : null}
            </div>
          </form>
        </FormProvider>
      </div>
    </details>
  );
}
