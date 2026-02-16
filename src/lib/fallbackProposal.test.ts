import { describe, expect, it } from "vitest";

import { buildFallbackProposal } from "./fallbackProposal";

describe("buildFallbackProposal", () => {
  it("returns a stable proposal shape with bounded qualification score", () => {
    const proposal = buildFallbackProposal({
      businessName: "NovaOps",
      businessType: "Automation consultancy",
      targetMarket: "E-commerce brands",
      leadMessage:
        "We need help improving retention emails and post-purchase flows across multiple lifecycle stages.",
      budgetContext: "$3k monthly",
      desiredOutcome: "Increase repeat purchases by 20% in 90 days",
      tone: "consultative",
    });

    expect(proposal.offerOptions).toHaveLength(3);
    expect(proposal.qualificationScore).toBeGreaterThanOrEqual(25);
    expect(proposal.qualificationScore).toBeLessThanOrEqual(95);
    expect(proposal.responseEmailDraft).toContain("Increase repeat purchases by 20% in 90 days");
    expect(proposal.nextActions.length).toBeGreaterThan(0);
  });
});
