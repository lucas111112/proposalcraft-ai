"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BadgeDollarSign,
  Briefcase,
  CalendarClock,
  CircleCheck,
  Copy,
  Gauge,
  History,
  LayoutDashboard,
  Loader2,
  Rocket,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  WandSparkles,
} from "lucide-react";

import type { Proposal } from "@/types/proposal";

type Tone = "consultative" | "direct" | "premium";

type FormState = {
  businessName: string;
  businessType: string;
  targetMarket: string;
  leadMessage: string;
  budgetContext: string;
  desiredOutcome: string;
  tone: Tone;
  model: string;
};

type HistoryItem = {
  id: string;
  createdAt: string;
  source: "openai" | "fallback";
  form: FormState;
  proposal: Proposal;
};

const STORAGE_KEY = "proposalcraft-history-v1";

const demoForm: Omit<FormState, "model"> = {
  businessName: "Lumen Studio",
  businessType: "Web design agency",
  targetMarket: "Local service businesses",
  leadMessage:
    "Hey, we run a dental clinic with 3 locations. We need more booked consultations and a better website funnel. Looking for someone who can redesign our pages and improve lead conversion.",
  budgetContext: "$2k - $5k monthly",
  desiredOutcome: "Increase qualified consultation bookings by at least 30% in 60 days",
  tone: "consultative",
};

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

function scoreLabel(score: number) {
  if (score >= 80) return "High-fit lead";
  if (score >= 60) return "Promising lead";
  if (score >= 40) return "Medium-fit lead";
  return "Low-fit lead";
}

function normalizeModel(models: string[]) {
  const preferred = ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"];

  for (const candidate of preferred) {
    if (models.includes(candidate)) return candidate;
  }

  return models[0] ?? "gpt-4o-mini";
}

export default function Home() {
  const [availableModels, setAvailableModels] = useState<string[]>(["gpt-4o-mini"]);
  const [modelSource, setModelSource] = useState<"openai" | "fallback" | "cache" | null>(null);
  const [modelNote, setModelNote] = useState<string | null>(null);
  const [modelsLoading, setModelsLoading] = useState(true);

  const [form, setForm] = useState<FormState>({
    ...demoForm,
    model: "gpt-4o-mini",
  });

  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [source, setSource] = useState<"openai" | "fallback" | null>(null);
  const [activeModel, setActiveModel] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  useEffect(() => {
    async function loadModels() {
      try {
        const response = await fetch("/api/models");
        const payload = await response.json();

        if (!response.ok || !Array.isArray(payload.models) || payload.models.length === 0) {
          return;
        }

        const models = payload.models as string[];
        const defaultModel = normalizeModel(models);

        setAvailableModels(models);
        setModelSource(payload.source ?? null);
        setModelNote(payload.note ?? null);

        setForm((prev) => {
          if (models.includes(prev.model)) return prev;
          return { ...prev, model: defaultModel };
        });
      } catch {
        // Keep fallback model list from initial state.
      } finally {
        setModelsLoading(false);
      }
    }

    void loadModels();
  }, []);

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw) as HistoryItem[];
      setHistory(parsed);
      if (parsed[0]) {
        setProposal(parsed[0].proposal);
        setSource(parsed[0].source);
        setForm(parsed[0].form);
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const score = proposal?.qualificationScore ?? 0;
  const scoreWidth = useMemo(() => `${Math.max(0, Math.min(100, score))}%`, [score]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setNote(null);
    setCopied(false);

    try {
      const response = await fetch("/api/generate-proposal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const payload = await response.json();

      if (!response.ok) {
        setError(payload?.error ?? "Failed to generate proposal.");
        return;
      }

      const generated = payload.data as Proposal;
      const usedSource = payload.source as "openai" | "fallback";

      setProposal(generated);
      setSource(usedSource);
      setActiveModel(payload.model ?? form.model);
      setNote(payload.note ?? null);

      const item: HistoryItem = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        source: usedSource,
        form,
        proposal: generated,
      };

      setHistory((previous) => {
        const nextHistory = [item, ...previous].slice(0, 15);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextHistory));
        return nextHistory;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  async function copyEmailDraft() {
    if (!proposal?.responseEmailDraft) return;

    try {
      await navigator.clipboard.writeText(proposal.responseEmailDraft);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  function loadHistory(item: HistoryItem) {
    setForm(item.form);
    setProposal(item.proposal);
    setSource(item.source);
    setNote(null);
    setError(null);
    setCopied(false);
  }

  function loadDemoLead() {
    setForm((prev) => ({ ...demoForm, model: prev.model }));
    setError(null);
  }

  function clearForm() {
    setForm((prev) => ({
      businessName: "",
      businessType: "",
      targetMarket: "",
      leadMessage: "",
      budgetContext: "",
      desiredOutcome: "",
      tone: "consultative",
      model: prev.model,
    }));
    setError(null);
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-8 md:px-8">
        <header className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs text-cyan-300">
                <Sparkles className="h-3.5 w-3.5" />
                ProposalCraft AI
              </div>
              <h1 className="mt-3 text-3xl font-semibold md:text-4xl">
                Proposal engine for real agency revenue, not just AI demos
              </h1>
              <p className="mt-3 max-w-3xl text-slate-300">
                Turn unstructured inbound messages into scoped offers, pricing options, and
                send-ready replies in under 2 minutes.
              </p>
            </div>

            <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-sm">
              <p className="text-slate-400">Runtime mode</p>
              <p className="mt-1 inline-flex items-center gap-2 font-medium">
                <ShieldCheck className="h-4 w-4 text-emerald-300" />
                API guarded with rate limit and input caps
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-3 text-sm md:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <p className="inline-flex items-center gap-2 text-slate-400">
                <Target className="h-4 w-4" /> Best fit
              </p>
              <p className="mt-1 font-medium">Freelancers, agencies, boutique studios</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <p className="inline-flex items-center gap-2 text-slate-400">
                <BadgeDollarSign className="h-4 w-4" /> Monetization
              </p>
              <p className="mt-1 font-medium">Subscription + usage + team upsell</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <p className="inline-flex items-center gap-2 text-slate-400">
                <TrendingUp className="h-4 w-4" /> Competitive moat
              </p>
              <p className="mt-1 font-medium">Template intelligence + win-rate analytics</p>
            </div>
          </div>
        </header>

        <section className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="inline-flex items-center gap-2 text-xl font-semibold">
                  <LayoutDashboard className="h-5 w-5 text-cyan-300" />
                  Lead input
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Fast intake flow with model selection and reusable lead presets.
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={loadDemoLead}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium transition hover:border-cyan-500"
                >
                  Load demo lead
                </button>
                <button
                  type="button"
                  onClick={clearForm}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium transition hover:border-red-400"
                >
                  Clear
                </button>
              </div>
            </div>

            <form onSubmit={onSubmit} className="mt-5 space-y-5">
              <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-200">
                  <Briefcase className="h-4 w-4 text-cyan-300" /> Business profile
                </h3>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="space-y-2 text-sm">
                    <span>Business name</span>
                    <input
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 outline-none ring-cyan-500 transition focus:ring-2"
                      value={form.businessName}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, businessName: event.target.value }))
                      }
                      required
                    />
                  </label>

                  <label className="space-y-2 text-sm">
                    <span>Business type</span>
                    <input
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 outline-none ring-cyan-500 transition focus:ring-2"
                      value={form.businessType}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, businessType: event.target.value }))
                      }
                      required
                    />
                  </label>
                </div>

                <label className="space-y-2 text-sm">
                  <span>Target market</span>
                  <input
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 outline-none ring-cyan-500 transition focus:ring-2"
                    value={form.targetMarket}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, targetMarket: event.target.value }))
                    }
                    required
                  />
                </label>
              </section>

              <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-200">
                  <WandSparkles className="h-4 w-4 text-cyan-300" /> Lead context
                </h3>

                <label className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span>Lead message</span>
                    <span className="text-xs text-slate-400">{form.leadMessage.length}/5000</span>
                  </div>
                  <textarea
                    className="min-h-36 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 outline-none ring-cyan-500 transition focus:ring-2"
                    value={form.leadMessage}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, leadMessage: event.target.value }))
                    }
                    required
                  />
                </label>

                <div className="grid gap-4 md:grid-cols-2">
                  <label className="space-y-2 text-sm">
                    <span>Budget context</span>
                    <input
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 outline-none ring-cyan-500 transition focus:ring-2"
                      value={form.budgetContext}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, budgetContext: event.target.value }))
                      }
                      required
                    />
                  </label>

                  <label className="space-y-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span>Tone</span>
                      <span className="text-xs text-slate-400">proposal style</span>
                    </div>
                    <select
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 outline-none ring-cyan-500 transition focus:ring-2"
                      value={form.tone}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, tone: event.target.value as Tone }))
                      }
                    >
                      <option value="consultative">Consultative</option>
                      <option value="direct">Direct</option>
                      <option value="premium">Premium</option>
                    </select>
                  </label>
                </div>

                <label className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span>Desired outcome</span>
                    <span className="text-xs text-slate-400">{form.desiredOutcome.length}/500</span>
                  </div>
                  <textarea
                    className="min-h-24 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 outline-none ring-cyan-500 transition focus:ring-2"
                    value={form.desiredOutcome}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, desiredOutcome: event.target.value }))
                    }
                    required
                  />
                </label>
              </section>

              <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-200">
                  <Rocket className="h-4 w-4 text-cyan-300" /> Delivery settings
                </h3>

                <label className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span>Model</span>
                    {modelsLoading ? (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        loading
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">source: {modelSource ?? "fallback"}</span>
                    )}
                  </div>
                  <select
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 outline-none ring-cyan-500 transition focus:ring-2"
                    value={form.model}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, model: event.target.value }))
                    }
                    disabled={modelsLoading}
                  >
                    {availableModels.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                  {modelNote && <p className="text-xs text-amber-300">{modelNote}</p>}
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-cyan-500 px-4 py-3 font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-cyan-800"
                >
                  {loading ? "Generating proposal..." : "Generate proposal"}
                </button>
              </section>
            </form>

            {error && (
              <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {error}
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="inline-flex items-center gap-2 text-xl font-semibold">
                  <Gauge className="h-5 w-5 text-cyan-300" />
                  Proposal output
                </h2>
                {source && (
                  <span
                    className={`rounded-full px-2 py-1 text-xs ${
                      source === "openai"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {source === "openai" ? "OpenAI mode" : "Fallback mode"}
                  </span>
                )}
              </div>

              {activeModel && (
                <p className="mt-2 text-xs text-slate-400">Generated with model: {activeModel}</p>
              )}

              {note && <p className="mt-2 text-xs text-amber-300">{note}</p>}

              {!proposal ? (
                <p className="mt-5 rounded-lg border border-dashed border-slate-700 p-5 text-sm text-slate-400">
                  Your generated proposal will appear here.
                </p>
              ) : (
                <div className="mt-4 space-y-5 text-sm">
                  <div>
                    <p className="text-slate-400">Lead qualification</p>
                    <div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-cyan-500" style={{ width: scoreWidth }} />
                    </div>
                    <p className="mt-2 font-medium">
                      {proposal.qualificationScore}/100 - {scoreLabel(proposal.qualificationScore)}
                    </p>
                  </div>

                  <div>
                    <p className="text-slate-400">Business summary</p>
                    <p className="mt-1 leading-relaxed">{proposal.businessSummary}</p>
                  </div>

                  <div>
                    <p className="text-slate-400">Lead summary</p>
                    <p className="mt-1 leading-relaxed">{proposal.leadSummary}</p>
                  </div>

                  <div>
                    <p className="text-slate-400">Discovered needs</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      {proposal.discoveredNeeds.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="text-slate-400">Offer options</p>
                    <div className="mt-2 space-y-2">
                      {proposal.offerOptions.map((option) => (
                        <div key={option.name} className="rounded-lg border border-slate-700 p-3">
                          <p className="font-medium">
                            {option.name} - <span className="text-cyan-300">{option.price}</span>
                          </p>
                          <p className="text-slate-400">Timeline: {option.timeline}</p>
                          <ul className="mt-1 list-disc space-y-1 pl-5">
                            {option.deliverables.map((deliverable) => (
                              <li key={deliverable}>{deliverable}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-slate-400">Response email draft</p>
                      <button
                        type="button"
                        onClick={copyEmailDraft}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2 py-1 text-xs transition hover:border-cyan-500"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copied ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <pre className="mt-2 whitespace-pre-wrap rounded-lg border border-slate-700 bg-slate-950 p-3 text-xs leading-relaxed">
                      {proposal.responseEmailDraft}
                    </pre>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <p className="inline-flex items-center gap-1 text-slate-400">
                        <CircleCheck className="h-3.5 w-3.5" />
                        Statement of work
                      </p>
                      <ul className="mt-2 list-disc space-y-1 pl-5">
                        {proposal.statementOfWork.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="inline-flex items-center gap-1 text-slate-400">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Risks
                      </p>
                      <ul className="mt-2 list-disc space-y-1 pl-5">
                        {proposal.risks.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <p className="inline-flex items-center gap-1 text-slate-400">
                        <Rocket className="h-3.5 w-3.5" />
                        Next actions
                      </p>
                      <ul className="mt-2 list-disc space-y-1 pl-5">
                        {proposal.nextActions.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="inline-flex items-center gap-1 text-slate-400">
                        <CalendarClock className="h-3.5 w-3.5" />
                        Follow-up plan
                      </p>
                      <ul className="mt-2 list-disc space-y-1 pl-5">
                        {proposal.followUpPlan.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
              <h3 className="inline-flex items-center gap-2 text-lg font-semibold">
                <BadgeDollarSign className="h-4 w-4 text-emerald-300" />
                Profit engine blueprint
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-300">
                <li className="inline-flex items-start gap-2">
                  <CircleCheck className="mt-0.5 h-4 w-4 text-emerald-300" />
                  Starter plan: 50 generations/month for solo freelancers.
                </li>
                <li className="inline-flex items-start gap-2">
                  <CircleCheck className="mt-0.5 h-4 w-4 text-emerald-300" />
                  Pro plan: template library + custom model controls.
                </li>
                <li className="inline-flex items-start gap-2">
                  <CircleCheck className="mt-0.5 h-4 w-4 text-emerald-300" />
                  Team plan: shared pipeline, approval flow, reporting.
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
              <h3 className="inline-flex items-center gap-2 text-lg font-semibold">
                <History className="h-4 w-4 text-cyan-300" /> Recent generations
              </h3>
              {history.length === 0 ? (
                <p className="mt-2 text-sm text-slate-400">No runs yet.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm">
                  {history.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => loadHistory(item)}
                        className="w-full rounded-lg border border-slate-700 px-3 py-2 text-left transition hover:border-cyan-500"
                      >
                        <p className="font-medium">{item.form.businessName}</p>
                        <p className="text-xs text-slate-400">
                          {formatDate(item.createdAt)} · {item.form.businessType} · {item.source}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
