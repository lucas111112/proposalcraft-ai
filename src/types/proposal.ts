import { z } from "zod";

export const offerOptionSchema = z.object({
  name: z.string(),
  price: z.string(),
  timeline: z.string(),
  deliverables: z.array(z.string()),
});

export const proposalSchema = z.object({
  businessSummary: z.string(),
  leadSummary: z.string(),
  qualificationScore: z.number().min(0).max(100),
  discoveredNeeds: z.array(z.string()),
  offerOptions: z.array(offerOptionSchema).min(1).max(3),
  responseEmailDraft: z.string(),
  statementOfWork: z.array(z.string()),
  risks: z.array(z.string()),
  nextActions: z.array(z.string()),
  followUpPlan: z.array(z.string()),
});

export type OfferOption = z.infer<typeof offerOptionSchema>;
export type Proposal = z.infer<typeof proposalSchema>;

export type GenerateProposalInput = {
  businessName: string;
  businessType: string;
  targetMarket: string;
  leadMessage: string;
  budgetContext: string;
  desiredOutcome: string;
  tone: "consultative" | "direct" | "premium";
  model?: string;
};
