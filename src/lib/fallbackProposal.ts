import { type GenerateProposalInput, type Proposal } from "@/types/proposal";

function estimateScore(input: GenerateProposalInput) {
  let score = 45;
  if (input.leadMessage.length > 150) score += 12;
  if (input.budgetContext && !input.budgetContext.toLowerCase().includes("unknown")) score += 10;
  if (input.desiredOutcome.length > 40) score += 8;
  if (input.targetMarket.length > 10) score += 5;
  return Math.min(95, Math.max(25, score));
}

export function buildFallbackProposal(input: GenerateProposalInput): Proposal {
  const score = estimateScore(input);

  return {
    businessSummary: `${input.businessName} is a ${input.businessType} business targeting ${input.targetMarket}.`,
    leadSummary: `Lead needs: ${input.desiredOutcome}. Budget context: ${input.budgetContext || "Not specified"}.`,
    qualificationScore: score,
    discoveredNeeds: [
      "Clear problem framing and success metrics",
      "Defined delivery timeline with weekly milestones",
      "Transparent pricing options and scope boundaries",
      "Faster communication cadence during onboarding",
    ],
    offerOptions: [
      {
        name: "Starter Validation Sprint",
        price: "$790",
        timeline: "7 days",
        deliverables: [
          "Discovery call + requirements map",
          "One core deliverable shipped",
          "Post-delivery optimization checklist",
        ],
      },
      {
        name: "Growth Package",
        price: "$1,950",
        timeline: "21 days",
        deliverables: [
          "Multi-step implementation",
          "Weekly performance review",
          "Handover docs + SOPs",
        ],
      },
      {
        name: "Premium Retainer",
        price: "$3,400 / month",
        timeline: "Rolling monthly",
        deliverables: [
          "Priority support and rapid iteration",
          "Monthly strategy refresh",
          "Advanced reporting and roadmap planning",
        ],
      },
    ],
    responseEmailDraft: `Hi there,\n\nThanks for sharing your goals around ${input.desiredOutcome}. I mapped a few implementation paths that can get you outcomes quickly while keeping scope controlled.\n\nI can start with a short validation sprint to deliver an immediate win, then scale into a growth package if the metrics look strong.\n\nIf useful, I can send a detailed scope and kickoff timeline today.\n\nBest,\n${input.businessName}`,
    statementOfWork: [
      "Confirm goals, constraints, and measurable success criteria.",
      "Deliver scoped milestones with written acceptance criteria.",
      "Provide end-of-project handover with recommendations for next quarter.",
    ],
    risks: [
      "Lead expectations may outgrow agreed scope",
      "Budget constraints can delay premium features",
      "Slow feedback loops can impact delivery speed",
    ],
    nextActions: [
      "Send proposal within 30 minutes",
      "Offer two meeting slots in next 48h",
      "Attach a one-page scope summary to reduce negotiation time",
    ],
    followUpPlan: [
      "Day 1: Send proposal + clear CTA",
      "Day 3: Follow up with a concise case study",
      "Day 6: Final check-in with revised scope option",
    ],
  };
}
