"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Checkbox } from "@/components/ui/Choice";
import Select from "@/components/ui/Select";
import { buttonClass } from "@/components/ui/actions";
import { useCustomerData } from "@/features/customer/CustomerData";
import {
  preferenceCategories,
  type Preferences,
} from "@/features/customer/contract";
import { catalogueCategories } from "@/lib/catalogue";
import { AccountLoadError, AccountSkeleton } from "./ui";

const languages = [
  { value: "ru", label: "Русский" },
  { value: "kk", label: "Қазақша" },
  { value: "en", label: "English" },
] as const;

const categories = preferenceCategories.map((id) => ({
  id,
  label: catalogueCategories.find((entry) => entry.id === id)?.label ?? id,
}));

export default function CustomerPreferences() {
  const { profile, failed, refresh, savePreferences } = useCustomerData();
  const [draft, setDraft] = useState<Preferences>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const values = draft ?? profile?.preferences;

  if (!values) {
    return failed ? (
      <AccountLoadError retry={refresh}>
        Не удалось загрузить настройки.
      </AccountLoadError>
    ) : (
      <AccountSkeleton />
    );
  }

  async function save(values: Preferences) {
    setError("");
    setSaving(true);
    try {
      await savePreferences(values);
      setDraft(undefined);
      toast.success("Настройки сохранены");
    } catch {
      setError("Не удалось сохранить настройки. Попробуйте ещё раз.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="grid w-full gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void save(values);
      }}
    >
      {failed && (
        <AccountLoadError retry={refresh}>
          Не удалось обновить настройки.
        </AccountLoadError>
      )}
      <div className="grid justify-items-start gap-2">
        <Select
          label="Предпочитаемый язык"
          options={languages}
          value={values.language}
          disabled={saving}
          onValueChange={(language) => setDraft({ ...values, language })}
          className="w-full sm:max-w-64"
        />
        <p className="text-label text-muted-readable">
          Сейчас интерфейс DamTap доступен на русском языке.
        </p>
      </div>
      <fieldset
        className="grid gap-2"
        disabled={saving}
      >
        <legend className="mb-2 font-extrabold">Уведомления в DamTap</legend>
        <label className="flex min-h-10 items-center gap-3 text-label">
          <Checkbox
            checked={values.pickupReminders}
            onChange={(event) =>
              setDraft({
                ...values,
                pickupReminders: event.currentTarget.checked,
              })
            }
          />
          Напоминать о самовывозе
        </label>
        <label className="flex min-h-10 items-center gap-3 text-label">
          <Checkbox
            checked={values.newOfferNotifications}
            onChange={(event) =>
              setDraft({
                ...values,
                newOfferNotifications: event.currentTarget.checked,
              })
            }
          />
          Сообщать о новых предложениях в моих заведениях
        </label>
      </fieldset>
      <fieldset
        className="grid gap-x-4 sm:grid-cols-2"
        disabled={saving}
      >
        <legend className="mb-2 font-extrabold">Любимые категории</legend>
        {categories.map(({ id, label }) => (
          <label
            key={id}
            className="flex min-h-10 items-center gap-3 text-label"
          >
            <Checkbox
              checked={values.categories.includes(id)}
              onChange={(event) => {
                const categories = event.currentTarget.checked
                  ? [...values.categories, id]
                  : values.categories.filter((category) => category !== id);
                setDraft({ ...values, categories });
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="grid justify-items-start gap-2">
        <button
          type="submit"
          className={buttonClass()}
          disabled={saving || !draft}
        >
          {saving ? "Сохраняем…" : "Сохранить настройки"}
        </button>
        {error && (
          <p
            role="alert"
            className="text-label text-error"
          >
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
