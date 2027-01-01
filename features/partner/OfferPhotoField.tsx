"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import Combobox from "@/components/ui/Combobox";
import imagePaths from "@/features/offers/model/generated-images.json";
import {
  maxPhotoBytes,
  offerPhotoId,
  partnerPhotoPath,
} from "@/features/offers/model/images";
import { record } from "@/shared/api/client";
import { buttonClass } from "@/components/ui/actions";

export default function OfferPhotoField({
  restaurant,
  current,
  allowStatic = false,
}: {
  restaurant: string;
  current?: string;
  allowStatic?: boolean;
}) {
  const [selected, setSelected] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const active = useRef<XMLHttpRequest | null>(null);
  useEffect(
    () => () => {
      if (active.current) {
        active.current.onloadend = null;
        active.current.abort();
      }
    },
    [],
  );

  function upload(file: File | undefined) {
    if (!file || active.current) return;
    setError("");
    if (file.type !== "image/jpeg" && file.type !== "image/png") {
      setError("Поддерживаются фото JPEG и PNG.");
      return;
    }
    if (!file.size || file.size > maxPhotoBytes) {
      setError("Выберите фото размером до 4 МБ.");
      return;
    }

    const xhr = new XMLHttpRequest();
    active.current = xhr;
    setProgress(0);
    xhr.open("POST", partnerPhotoPath(restaurant));
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.setRequestHeader("X-DamTap-Request", "auth");
    xhr.responseType = "json";
    xhr.timeout = 20_000;
    xhr.upload.onprogress = ({ loaded, total, lengthComputable }) => {
      if (lengthComputable && total)
        setProgress(Math.round((loaded / total) * 100));
    };
    xhr.onloadend = () => {
      active.current = null;
      setProgress(null);
      const response: unknown = xhr.response;
      const result = record(response) ? response : null;
      if (
        xhr.status === 201 &&
        typeof result?.image === "string" &&
        offerPhotoId(result.image)
      ) {
        setSelected(result.image);
        return;
      }
      const message = result?.detail ?? result?.title;
      setError(
        typeof message === "string" && xhr.status < 500
          ? message
          : "Фото не загрузилось. Попробуйте ещё раз.",
      );
    };
    xhr.send(file);
  }

  const currentId = current && offerPhotoId(current);
  const uploaded = selected || (currentId && current);
  const src = uploaded ? partnerPhotoPath(restaurant, uploaded) : current;
  return (
    <fieldset className="grid min-w-0 gap-2 sm:col-span-2">
      <legend className="mb-2 text-label font-semibold">
        Фото предложения
      </legend>
      <div
        className={`flex flex-wrap items-center gap-3 rounded-small border border-dashed p-3 ${dragging ? "border-primary bg-green-soft" : "border-border"}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (progress === null) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          upload(event.dataTransfer.files[0]);
        }}
      >
        {src && (
          <Image
            src={src}
            width={112}
            height={80}
            alt={
              uploaded ? "Предпросмотр фото блюда" : "Иллюстрация предложения"
            }
            unoptimized={Boolean(uploaded)}
            className="aspect-7/5 w-28 rounded-small object-cover"
          />
        )}
        <div className="grid justify-items-start gap-2">
          <button
            type="button"
            className={buttonClass("outline")}
            disabled={progress !== null}
            onClick={() => picker.current?.click()}
          >
            <ImagePlus
              aria-hidden
              size={17}
            />
            {src ? "Заменить фото" : "Выбрать фото"}
          </button>
          <span className="text-meta text-muted-readable">
            JPEG или PNG, до 4 МБ. Можно перетащить файл сюда.
          </span>
        </div>
      </div>
      <input
        ref={picker}
        type="file"
        accept="image/jpeg,image/png"
        aria-label="Файл фотографии"
        hidden
        onChange={(event) => {
          upload(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <input
        type="hidden"
        name="image"
        value={selected || (allowStatic ? currentId && current : "") || ""}
      />
      {progress !== null && (
        <div
          data-photo-uploading
          role="status"
          className="grid gap-1 text-meta"
        >
          {progress === 100 ? "Обрабатываем фото…" : "Загружаем фото…"}
          <progress
            aria-label="Загрузка фото"
            max={100}
            value={progress}
          />
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="text-label text-error"
        >
          {error}
        </p>
      )}
      {selected && !error && progress === null && (
        <p
          role="status"
          className="text-meta text-muted-readable"
        >
          Фото загружено. Сохраните изменения.
        </p>
      )}
      {allowStatic && !currentId && !selected && (
        <details className="text-label">
          <summary className="cursor-pointer font-semibold">
            Готовые иллюстрации
          </summary>
          <div className="mt-2">
            <Combobox
              label="Путь к изображению"
              name="legacyImage"
              defaultValue={current}
              maxLength={255}
              options={imagePaths.map((value) => ({ value, label: value }))}
            />
          </div>
        </details>
      )}
    </fieldset>
  );
}
