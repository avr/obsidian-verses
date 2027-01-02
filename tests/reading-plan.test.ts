import { describe, expect, it } from "vitest";
import { parseReferenceList } from "../src/util/multi-ref";
import {
  lookupF260Day,
  lookupNavigatorsDay,
  lookupPlanDay,
  navigatorsDefaultForDate,
  planDayParses,
  READING_PLAN_OPTIONS,
} from "../src/plans";
import { rewriteF260Reading } from "../src/plans/rewrite";
import { F260_FOUNDATIONS_READINGS } from "../src/plans/f260-foundations-data";
import { F260_NT_READINGS } from "../src/plans/f260-nt-data";
import { F260_OT_READINGS } from "../src/plans/f260-ot-data";
import {
  NAVIGATORS_MONTHS,
  NAVIGATORS_READINGS,
} from "../src/plans/navigators-data";

describe("reading plan options", () => {
  it("lists None plus the five bundled plans", () => {
    expect(READING_PLAN_OPTIONS.map((o) => o.id)).toEqual([
      "none",
      "navigators",
      "f260-foundations",
      "f260-nt",
      "f260-ot",
      "f260-ot-nt",
    ]);
  });
});

describe("rewriteF260Reading", () => {
  it("splits Genesis 33, 35 into two citations", () => {
    expect(rewriteF260Reading("Genesis 33, 35")).toEqual([
      "Genesis 33",
      "Genesis 35",
    ]);
  });

  it("keeps chapter ranges as one citation", () => {
    expect(rewriteF260Reading("Nahum 1-3")).toEqual(["Nahum 1-3"]);
    expect(rewriteF260Reading("Genesis 1-2")).toEqual(["Genesis 1-2"]);
    expect(rewriteF260Reading("Daniel 9-10, 12")).toEqual([
      "Daniel 9-10",
      "Daniel 12",
    ]);
  });

  it("rewrites mixed F260 shorthand so each piece parses", () => {
    expect(rewriteF260Reading("Genesis 25:19-34, 26")).toEqual([
      "Genesis 25:19-34",
      "Genesis 26",
    ]);
    expect(rewriteF260Reading("Genesis 50 – Exodus 1")).toEqual([
      "Genesis 50",
      "Exodus 1",
    ]);
    expect(rewriteF260Reading("Exodus 13:17-14")).toEqual([
      "Exodus 13:17-14:31",
    ]);
    expect(rewriteF260Reading("Acts 17-18:17")).toEqual(["Acts 17:1-18:17"]);
    expect(rewriteF260Reading("1 Samuel 28; 31")).toEqual([
      "1 Samuel 28",
      "1 Samuel 31",
    ]);
    expect(rewriteF260Reading("2 Samuel 3:1, 5, Psalm 23")).toEqual([
      "2 Samuel 3:1",
      "2 Samuel 5",
      "Psalm 23",
    ]);
  });
});

describe("plan lookup", () => {
  it("returns Navigators December reading 17 with plan day 17", () => {
    const fill = lookupNavigatorsDay("December", 17);
    expect(fill).not.toBeNull();
    expect(fill!.dayId).toBe("17");
    expect(fill!.reference).toBe(
      "John 19:17-27, Revelation 14, Job 36:16-33, Nahum 1-3",
    );
    expect(fill!.citations).toEqual([
      "John 19:17-27",
      "Revelation 14",
      "Job 36:16-33",
      "Nahum 1-3",
    ]);
  });

  it("defaults Navigators to today on days 1-25 and marks 26-31 free", () => {
    expect(navigatorsDefaultForDate(new Date(2027, 0, 1))).toEqual({
      month: "January",
      reading: 1,
      freeDay: false,
    });
    expect(navigatorsDefaultForDate(new Date(2026, 11, 17))).toEqual({
      month: "December",
      reading: 17,
      freeDay: false,
    });
    expect(navigatorsDefaultForDate(new Date(2026, 11, 26))).toEqual({
      month: "December",
      reading: null,
      freeDay: true,
    });
  });

  it("looks up F260 week and reading without guessing a calendar day", () => {
    const foundations = lookupF260Day("f260-foundations", 4, 4);
    expect(foundations!.dayId).toBe("4-4");
    expect(foundations!.citations).toEqual(["Genesis 33", "Genesis 35"]);
    expect(foundations!.reference).toBe("Genesis 33; Genesis 35");

    const ot = lookupF260Day("f260-ot", 1, 1);
    expect(ot!.citations).toEqual(["Genesis 1", "Psalm 1"]);
    expect(ot!.dayId).toBe("1-1");

    const nt = lookupF260Day("f260-nt", 12, 3);
    expect(nt!.citations).toEqual(["1 Thessalonians 5"]);
    expect(nt!.dayId).toBe("12-3");
  });

  it("combines F260 OT then NT for the same week and reading", () => {
    const fill = lookupPlanDay("f260-ot-nt", { week: 12, reading: 3 });
    expect(fill).not.toBeNull();
    expect(fill!.dayId).toBe("12-3");
    const ot = lookupF260Day("f260-ot", 12, 3)!;
    const nt = lookupF260Day("f260-nt", 12, 3)!;
    expect(fill!.citations).toEqual([...ot.citations, ...nt.citations]);
    expect(fill!.citations[0]).toBe(ot.citations[0]);
    expect(fill!.citations.at(-1)).toBe(nt.citations.at(-1));
    expect(fill!.reference.startsWith(ot.citations[0]!)).toBe(true);
    expect(fill!.reference.endsWith(nt.citations.at(-1)!)).toBe(true);
  });

  it("returns null until a day is fully picked", () => {
    expect(lookupPlanDay("none", { reading: 1 })).toBeNull();
    expect(lookupPlanDay("navigators", { month: "December" })).toBeNull();
    expect(lookupPlanDay("f260-nt", { week: 12 })).toBeNull();
  });
});

describe("picked refs parse", () => {
  it("parses every Navigators day", () => {
    for (const month of NAVIGATORS_MONTHS) {
      const days = NAVIGATORS_READINGS[month];
      expect(days).toHaveLength(25);
      days.forEach((citations, i) => {
        const fill = lookupNavigatorsDay(month, i + 1)!;
        expect(fill.citations).toEqual([...citations]);
        const parsed = parseReferenceList(fill.reference);
        expect(parsed.errors, `${month} ${i + 1}: ${fill.reference}`).toEqual(
          [],
        );
        expect(parsed.refs).toHaveLength(citations.length);
        expect(planDayParses(fill)).toBe(true);
      });
    }
  });

  it("parses every F260 day, including OT+NT", () => {
    const plans = [
      ["f260-foundations", F260_FOUNDATIONS_READINGS],
      ["f260-nt", F260_NT_READINGS],
      ["f260-ot", F260_OT_READINGS],
    ] as const;
    for (const [plan, table] of plans) {
      expect(table).toHaveLength(52);
      for (let week = 1; week <= 52; week++) {
        expect(table[week - 1]).toHaveLength(5);
        for (let reading = 1; reading <= 5; reading++) {
          const fill = lookupF260Day(plan, week, reading)!;
          const parsed = parseReferenceList(fill.reference);
          expect(
            parsed.errors,
            `${plan} ${week}-${reading}: ${fill.reference}`,
          ).toEqual([]);
          expect(planDayParses(fill)).toBe(true);
        }
      }
    }
    for (let week = 1; week <= 52; week++) {
      for (let reading = 1; reading <= 5; reading++) {
        const fill = lookupPlanDay("f260-ot-nt", { week, reading })!;
        expect(planDayParses(fill)).toBe(true);
        expect(fill.dayId).toBe(`${week}-${reading}`);
      }
    }
  });
});
