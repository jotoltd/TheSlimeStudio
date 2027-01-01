"use client";

import { useEffect, useState } from "react";
import {
  SESSION_COLOR_DEFAULTS,
  SESSION_COLORS_KEY,
  parseSessionColors,
  type SessionColors,
} from "@/lib/session-types";

// Admin-editable session type colours (site_content key `session_type_colors`).
// Falls back to defaults until the fetch resolves or if it fails.
export function useSessionColors(): [SessionColors, (c: SessionColors) => void] {
  const [colors, setColors] = useState<SessionColors>(SESSION_COLOR_DEFAULTS);

  useEffect(() => {
    fetch("/api/admin/content")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const raw = d?.content?.[SESSION_COLORS_KEY];
        if (typeof raw === "string") setColors(parseSessionColors(raw));
      })
      .catch(() => {});
  }, []);

  return [colors, setColors];
}
