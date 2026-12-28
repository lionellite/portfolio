import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getMutationErrorMessage(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : "";
  if (!raw) return fallback;
  try {
    const issues: unknown = JSON.parse(raw);
    if (Array.isArray(issues) && issues.length > 0) {
      return issues
        .slice(0, 3)
        .map(issue => {
          const item = issue as { path?: unknown[]; message?: string };
          const field = Array.isArray(item.path) && item.path.length ? item.path.join(".") : "";
          return field ? `${field} : ${item.message ?? "valeur invalide"}` : item.message ?? "valeur invalide";
        })
        .join(" · ");
    }
  } catch {
    // Message d'erreur simple (non JSON)
  }
  return raw.length <= 200 ? raw : fallback;
}
