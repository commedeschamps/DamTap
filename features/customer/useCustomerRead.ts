"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "@/features/auth/Session";
import { ApiError } from "@/shared/api/client";
import { customerChanged, customerRequest } from "./api";

export default function useCustomerRead<T>(
  path: string | null,
  decode: (data: unknown) => T,
) {
  const { user, expire } = useSession();
  const subject = user?.id;
  const key = subject && path ? JSON.stringify([subject, path]) : null;
  const [revision, setRevision] = useState(0);
  const writes = useRef(0);
  const [result, setResult] = useState<{
    key: string;
    data?: T;
    failed: boolean;
  }>();

  useEffect(() => {
    if (!subject || !path || !key) return;
    const controller = new AbortController();
    const observed = writes.current;
    void customerRequest(subject, path, decode, {
      signal: controller.signal,
    }).then(
      (data) => {
        if (!controller.signal.aborted && observed === writes.current)
          setResult({ key, data, failed: false });
      },
      (error: unknown) => {
        if (controller.signal.aborted || observed !== writes.current) return;
        if (error instanceof ApiError && error.status === 401) expire();
        else
          setResult((previous) => ({
            key,
            data: previous?.key === key ? previous.data : undefined,
            failed: true,
          }));
      },
    );
    return () => controller.abort();
  }, [decode, expire, key, path, revision, subject]);

  useEffect(() => {
    if (!key) return;
    function sync(event: StorageEvent) {
      if (event.key === customerChanged) setRevision((value) => value + 1);
    }
    const focus = () => setRevision((value) => value + 1);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", focus);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", focus);
    };
  }, [key]);

  return {
    data: result?.key === key ? result.data : undefined,
    failed: result?.key === key && result.failed,
    reload: () => setRevision((value) => value + 1),
    setData: (data: T) => {
      if (!key) return;
      writes.current += 1;
      setResult({ key, data, failed: false });
    },
  };
}
