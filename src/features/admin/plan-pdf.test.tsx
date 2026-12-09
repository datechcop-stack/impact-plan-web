// @vitest-environment node
import { renderToBuffer } from "@react-pdf/renderer";
import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PlanDocument, planPdfFilename, type PdfPlan } from "./plan-pdf";

const entry = (title: string, score: number): PdfPlan["components"][number]["entries"][number] => ({
  title,
  dueDate: "2026-11-30",
  manager: { fullName: "Sample Manager" },
  objectives: [
    {
      text: "Deliver the programme rollout\n• phase one\n• phase two",
      successCriteria: [
        { text: "Launched in 3 regions" },
        { text: "1. survey done\n2. report shared" },
      ],
    },
  ],
  selfAssessment: {
    result: "ACHIEVED",
    resultText: "• Delivered report • Trained 20 staff\nOverall strong year.",
  },
  pmReview: {
    score,
    comment: "Good work.\n• Clear reporting",
    status: "REVIEWED",
    reviewer: { fullName: "Sample PM" },
  },
});

const plan: PdfPlan = {
  year: 2026,
  status: "FINALIZED",
  finalScore: "84.5",
  lineManagerComment: "Strong year.\n• Led delivery\n• Mentored juniors",
  recommendation: "Promotion",
  employeeFeedback: "Thanks",
  employeeFeedbackAt: "2026-12-01",
  submittedAt: "2026-11-20",
  owner: {
    fullName: "Sample Person",
    email: "sample@example.com",
    jobTitle: "Programme Associate",
    lineManager: { fullName: "Sample Lead" },
  },
  components: [
    {
      type: "PROJECTS",
      enabled: true,
      weight: 60,
      entries: Array.from({ length: 4 }, (_, i) => entry(`Project ${i + 1}`, 80 + i)),
    },
    { type: "TECH_PERSONAL", enabled: true, weight: 40, entries: [entry("Certification", 90)] },
    { type: "BD", enabled: false, weight: 0, entries: [] },
  ],
};

describe("plan PDF", () => {
  it("renders a multi-page PDF for a finalized plan", async () => {
    const buffer = await renderToBuffer(<PlanDocument plan={plan} />);
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
    expect(buffer.length).toBeGreaterThan(5000);
    if (process.env.PLAN_PDF_OUT) writeFileSync(process.env.PLAN_PDF_OUT, buffer);
  }, 30_000);

  it("builds a safe filename", () => {
    expect(planPdfFilename({ ...plan, owner: { ...plan.owner, fullName: "Ada O'Brien" } })).toBe(
      "impact-plan-2026-Ada-O-Brien.pdf",
    );
  });
});
