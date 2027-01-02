import { parseReferenceList } from "../util/multi-ref";
import {
  F260_FOUNDATIONS_ATTRIBUTION,
  F260_FOUNDATIONS_READINGS,
} from "./f260-foundations-data";
import { F260_NT_ATTRIBUTION, F260_NT_READINGS } from "./f260-nt-data";
import { F260_OT_ATTRIBUTION, F260_OT_READINGS } from "./f260-ot-data";
import {
  NAVIGATORS_ATTRIBUTION,
  NAVIGATORS_MONTHS,
  NAVIGATORS_READINGS,
} from "./navigators-data";
import { joinPlanCitations } from "./rewrite";

export type ReadingPlanId =
  | "none"
  | "navigators"
  | "f260-foundations"
  | "f260-nt"
  | "f260-ot"
  | "f260-ot-nt";

export const READING_PLAN_OPTIONS: ReadonlyArray<{
  id: ReadingPlanId;
  label: string;
}> = [
  { id: "none", label: "None" },
  { id: "navigators", label: "Navigators" },
  { id: "f260-foundations", label: "F260 Foundations" },
  { id: "f260-nt", label: "F260 New Testament" },
  { id: "f260-ot", label: "F260 Old Testament" },
  { id: "f260-ot-nt", label: "F260 Old and New Testament" },
];

export const PLAN_ATTRIBUTIONS: Record<
  Exclude<ReadingPlanId, "none">,
  string
> = {
  navigators: NAVIGATORS_ATTRIBUTION,
  "f260-foundations": F260_FOUNDATIONS_ATTRIBUTION,
  "f260-nt": F260_NT_ATTRIBUTION,
  "f260-ot": F260_OT_ATTRIBUTION,
  "f260-ot-nt": `${F260_OT_ATTRIBUTION} ${F260_NT_ATTRIBUTION}`,
};

export { NAVIGATORS_MONTHS };

export interface PlanDayFill {
  citations: string[];
  reference: string;
  /** Filename stem: Navigators reading number, or F260 `week-reading`. */
  dayId: string;
}

export interface NavigatorsSelection {
  month: (typeof NAVIGATORS_MONTHS)[number];
  reading: number;
}

export interface F260Selection {
  week: number;
  reading: number;
}

export function normalizeReadingPlanId(value: unknown): ReadingPlanId {
  return READING_PLAN_OPTIONS.some((o) => o.id === value)
    ? (value as ReadingPlanId)
    : "none";
}

export function isF260Plan(plan: ReadingPlanId): boolean {
  return (
    plan === "f260-foundations" ||
    plan === "f260-nt" ||
    plan === "f260-ot" ||
    plan === "f260-ot-nt"
  );
}

export function navigatorsMonthName(
  monthIndex: number,
): (typeof NAVIGATORS_MONTHS)[number] | null {
  return NAVIGATORS_MONTHS[monthIndex] ?? null;
}

/**
 * Default Navigators day for a calendar date.
 * Days 1–25 map to that reading. Days 26–31 are free days.
 */
export function navigatorsDefaultForDate(date: Date): {
  month: (typeof NAVIGATORS_MONTHS)[number];
  reading: number | null;
  freeDay: boolean;
} {
  const month = NAVIGATORS_MONTHS[date.getMonth()] ?? "January";
  const day = date.getDate();
  if (day >= 1 && day <= 25) {
    return { month, reading: day, freeDay: false };
  }
  return { month, reading: null, freeDay: true };
}

function f260Day(
  table: readonly (readonly (readonly string[])[])[],
  week: number,
  reading: number,
): readonly string[] | null {
  if (week < 1 || week > 52 || reading < 1 || reading > 5) return null;
  return table[week - 1]?.[reading - 1] ?? null;
}

export function lookupNavigatorsDay(
  month: string,
  reading: number,
): PlanDayFill | null {
  if (reading < 1 || reading > 25) return null;
  const days = NAVIGATORS_READINGS[month as (typeof NAVIGATORS_MONTHS)[number]];
  const citations = days?.[reading - 1];
  if (!citations) return null;
  return {
    citations: [...citations],
    reference: joinPlanCitations(citations, ", "),
    dayId: String(reading),
  };
}

export function lookupF260Day(
  plan: Exclude<ReadingPlanId, "none" | "navigators">,
  week: number,
  reading: number,
): PlanDayFill | null {
  const dayId = `${week}-${reading}`;
  if (plan === "f260-ot-nt") {
    const ot = f260Day(F260_OT_READINGS, week, reading);
    const nt = f260Day(F260_NT_READINGS, week, reading);
    if (!ot || !nt) return null;
    const citations = [...ot, ...nt];
    return {
      citations,
      reference: joinPlanCitations(citations, "; "),
      dayId,
    };
  }
  const table =
    plan === "f260-foundations"
      ? F260_FOUNDATIONS_READINGS
      : plan === "f260-nt"
        ? F260_NT_READINGS
        : F260_OT_READINGS;
  const citations = f260Day(table, week, reading);
  if (!citations) return null;
  return {
    citations: [...citations],
    reference: joinPlanCitations(citations, "; "),
    dayId,
  };
}

export function lookupPlanDay(
  plan: ReadingPlanId,
  selection: {
    month?: string;
    reading?: number;
    week?: number;
  },
): PlanDayFill | null {
  if (plan === "none") return null;
  if (plan === "navigators") {
    if (!selection.month || selection.reading == null) return null;
    return lookupNavigatorsDay(selection.month, selection.reading);
  }
  if (selection.week == null || selection.reading == null) return null;
  return lookupF260Day(plan, selection.week, selection.reading);
}

/** True when every citation in a filled day parses as an Insert list. */
export function planDayParses(fill: PlanDayFill): boolean {
  const parsed = parseReferenceList(fill.reference);
  return parsed.errors.length === 0 && parsed.refs.length === fill.citations.length;
}

export function clampF260Week(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.min(52, Math.max(1, Math.round(n)));
}

export function clampF260Reading(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.min(5, Math.max(1, Math.round(n)));
}
