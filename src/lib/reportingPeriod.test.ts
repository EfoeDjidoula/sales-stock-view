import { describe, expect, it } from "vitest";
import { reportingRange } from "./reportingPeriod";

describe("reporting periods ending at N-1", () => {
  const now = new Date(2026, 11, 4, 13, 13);

  it("opens the Command Center on the previous operating day", () => {
    expect(reportingRange("day", now)).toEqual({ start: "2026-12-03", end: "2026-12-03" });
  });
  it("opens reconciliation on seven completed days", () => {
    expect(reportingRange("7d", now)).toEqual({ start: "2026-11-27", end: "2026-12-03" });
  });
  it("opens BI on thirty completed days", () => {
    expect(reportingRange("30d", now)).toEqual({ start: "2026-11-04", end: "2026-12-03" });
  });
  it("ends the ninety-day shortcut at N-1", () => {
    expect(reportingRange("90d", now)).toEqual({ start: "2026-09-05", end: "2026-12-03" });
  });
  it("ends the month shortcut at N-1", () => {
    expect(reportingRange("month", now)).toEqual({ start: "2026-12-01", end: "2026-12-03" });
  });
  it("ends the year shortcut at N-1", () => {
    expect(reportingRange("year", now)).toEqual({ start: "2026-01-01", end: "2026-12-03" });
  });
  it("allows day J only when explicitly selected", () => {
    expect(reportingRange("today", now)).toEqual({ start: "2026-12-04", end: "2026-12-04" });
  });
  it("uses the completed month on the first day of a month", () => {
    expect(reportingRange("month", new Date(2026, 11, 1))).toEqual({ start: "2026-11-01", end: "2026-11-30" });
  });
  it("uses the completed year on January first", () => {
    expect(reportingRange("year", new Date(2027, 0, 1))).toEqual({ start: "2026-01-01", end: "2026-12-31" });
  });
});