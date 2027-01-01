import { describe, it, expect } from "vitest";
import { complianceScore, ncMaxDueDate } from "./hse";

const base = { lastInspectionScore: 100, openCriticalNc: 0, safetyItemsTotal: 4, safetyItemsExpired: 0, openActions: 0, overdueActions: 0, daysSinceFireDrill: 30 };

describe("compliance score", () => {
  it("is 100 when everything is compliant", () => expect(complianceScore(base).score).toBe(100));
  it("removes 25 pts of the critical factor per open critical NC", () =>
    expect(complianceScore({ ...base, openCriticalNc: 2 }).score).toBe(88));
  it("drops the fire drill factor after 180 days", () =>
    expect(complianceScore({ ...base, daysSinceFireDrill: 181 }).score).toBe(90));
  it("penalises each overdue action and is not diluted by new future-due actions", () => {
    const one = complianceScore({ ...base, openActions: 1, overdueActions: 1 }).score;
    expect(one).toBe(98);
    expect(complianceScore({ ...base, openActions: 10, overdueActions: 1 }).score).toBe(one);
    expect(complianceScore({ ...base, openActions: 10, overdueActions: 4 }).score).toBe(90);
  });
});

describe("first deadline of a corrective action without hse.manage", () => {
  const from = new Date(2027, 0, 1);
  it("is 7 days for critical, 15 for major, 30 for minor", () => {
    expect(ncMaxDueDate("critical", from)).toBe("2027-01-08");
    expect(ncMaxDueDate("major", from)).toBe("2027-01-16");
    expect(ncMaxDueDate("minor", from)).toBe("2027-01-31");
  });
  it("falls back to the minor delay for an unknown severity", () => expect(ncMaxDueDate(undefined, from)).toBe("2027-01-31"));
});
