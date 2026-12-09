import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import { parseFormattedText } from "@/components/ui/formatted-text";
import { COMPONENT_META, statusLabel, type ComponentType, type PlanStatus } from "@/lib/plan";

export type PdfPlan = {
  year: number;
  status: PlanStatus;
  finalScore: number | string | null;
  lineManagerComment: string | null;
  recommendation: string | null;
  employeeFeedback: string | null;
  employeeFeedbackAt: string | null;
  submittedAt: string | null;
  owner: {
    fullName: string;
    email: string;
    jobTitle: string | null;
    lineManager: { fullName: string } | null;
  };
  components: Array<{
    type: ComponentType;
    enabled: boolean;
    weight: number;
    entries: Array<{
      title: string;
      dueDate: string;
      manager: { fullName: string };
      objectives: Array<{ text: string; successCriteria: Array<{ text: string }> }>;
      selfAssessment: { result: "ACHIEVED" | "PARTLY" | "NOT"; resultText: string } | null;
      pmReview: {
        score: number | null;
        comment: string | null;
        status: string;
        reviewer?: { fullName: string } | null;
      } | null;
    }>;
  }>;
};

const RESULT_LABEL = { ACHIEVED: "Achieved", PARTLY: "Partly achieved", NOT: "Not achieved" };

const navy = "#1b2a4a";
const muted = "#6b7280";
const border = "#e5e7eb";

const styles = StyleSheet.create({
  page: { padding: 36, paddingBottom: 48, fontSize: 9.5, color: navy, fontFamily: "Helvetica" },
  eyebrow: { fontSize: 8, color: muted, letterSpacing: 1, textTransform: "uppercase" },
  title: { fontSize: 18, fontWeight: "bold", marginTop: 4 },
  subtitle: { fontSize: 10, color: muted, marginTop: 3 },
  scoreRow: { flexDirection: "row", marginTop: 14, gap: 8 },
  scoreTile: { flexGrow: 1, borderWidth: 1, borderColor: border, borderRadius: 4, padding: 8 },
  scoreValue: { fontSize: 14, fontWeight: "bold", marginTop: 3 },
  section: { marginTop: 18 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 1.5,
    borderBottomColor: navy,
    paddingBottom: 4,
  },
  sectionTitle: { fontSize: 12, fontWeight: "bold" },
  sectionMeta: { fontSize: 9, color: muted },
  entry: { marginTop: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: border },
  entryTitle: { fontSize: 11, fontWeight: "bold" },
  entryMeta: { fontSize: 8.5, color: muted, marginTop: 2 },
  label: {
    fontSize: 7.5,
    color: muted,
    fontWeight: "bold",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginTop: 7,
    marginBottom: 2,
  },
  paragraph: { marginBottom: 2 },
  listItem: { flexDirection: "row", marginBottom: 2 },
  bullet: { width: 12 },
  listText: { flex: 1 },
  footer: {
    position: "absolute",
    bottom: 20,
    left: 36,
    right: 36,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7.5,
    color: muted,
  },
});

/** Text with its paragraphs, bullet lists and numbered lists, as entered in the app. */
function RichText({
  text,
  fallback = "—",
}: {
  text: string | null | undefined;
  fallback?: string;
}) {
  const blocks = text ? parseFormattedText(text) : [];
  if (!blocks.length) return <Text style={[styles.paragraph, { color: muted }]}>{fallback}</Text>;
  return (
    <View>
      {blocks.map((block, index) =>
        block.kind === "p" ? (
          <Text key={index} style={styles.paragraph}>
            {block.text}
          </Text>
        ) : (
          <View key={index}>
            {block.items.map((item, itemIndex) => (
              <View key={itemIndex} style={styles.listItem} wrap={false}>
                <Text style={styles.bullet}>{block.kind === "ul" ? "•" : `${itemIndex + 1}.`}</Text>
                <Text style={styles.listText}>{item}</Text>
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}

function componentScore(component: PdfPlan["components"][number]) {
  const scores = component.entries
    .filter((entry) => entry.pmReview?.status === "REVIEWED" && entry.pmReview.score != null)
    .map((entry) => entry.pmReview!.score!);
  if (!scores.length) return null;
  const score = scores.reduce((sum, value) => sum + value, 0) / scores.length;
  return { score, points: (score * component.weight) / 100 };
}

const round = (value: number) => Math.round(value * 10) / 10;

export function PlanDocument({ plan }: { plan: PdfPlan }) {
  const active = plan.components.filter((component) => component.enabled);
  const generated = new Date().toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <Document title={`${plan.owner.fullName} · Impact Plan ${plan.year}`} author="Impact Plan">
      <Page size="A4" style={styles.page}>
        <Text style={styles.eyebrow}>Impact Plan {plan.year}</Text>
        <Text style={styles.title}>{plan.owner.fullName}</Text>
        <Text style={styles.subtitle}>
          {plan.owner.jobTitle ?? plan.owner.email}
          {plan.owner.lineManager ? ` · Line manager: ${plan.owner.lineManager.fullName}` : ""}
        </Text>

        <View style={styles.scoreRow}>
          <View style={styles.scoreTile}>
            <Text style={styles.eyebrow}>Final score</Text>
            <Text style={styles.scoreValue}>
              {plan.finalScore != null ? `${round(Number(plan.finalScore))}%` : "Not finalized"}
            </Text>
          </View>
          <View style={styles.scoreTile}>
            <Text style={styles.eyebrow}>Status</Text>
            <Text style={styles.scoreValue}>{statusLabel(plan.status)}</Text>
          </View>
          <View style={styles.scoreTile}>
            <Text style={styles.eyebrow}>Self-assessment</Text>
            <Text style={styles.scoreValue}>
              {plan.submittedAt ? new Date(plan.submittedAt).toLocaleDateString() : "Not submitted"}
            </Text>
          </View>
        </View>

        {active.map((component) => {
          const result = componentScore(component);
          return (
            <View key={component.type} style={styles.section}>
              <View style={styles.sectionHeader} wrap={false}>
                <Text style={styles.sectionTitle}>{COMPONENT_META[component.type].label}</Text>
                <Text style={styles.sectionMeta}>
                  Weight {component.weight}%
                  {result
                    ? ` · Score ${round(result.score)}% · ${round(result.points)} points`
                    : " · Not scored"}
                </Text>
              </View>
              {component.entries.length === 0 ? (
                <Text style={[styles.entryMeta, { marginTop: 6 }]}>
                  No projects in this section.
                </Text>
              ) : (
                component.entries.map((entry, entryIndex) => (
                  <View key={entryIndex} style={styles.entry}>
                    <Text style={styles.entryTitle} minPresenceAhead={40}>
                      {entry.title}
                    </Text>
                    <Text style={styles.entryMeta}>
                      Project manager: {entry.manager.fullName} · Due{" "}
                      {new Date(entry.dueDate).toLocaleDateString()}
                    </Text>
                    {entry.objectives.map((objective, objectiveIndex) => (
                      <View key={objectiveIndex}>
                        <Text style={styles.label}>
                          {entry.objectives.length > 1
                            ? `Objective ${objectiveIndex + 1}`
                            : "Objective"}
                        </Text>
                        <RichText text={objective.text} />
                        <Text style={styles.label}>Success criteria</Text>
                        {objective.successCriteria.map((criterion, criterionIndex) => (
                          <View key={criterionIndex} style={styles.listItem}>
                            <Text style={styles.bullet}>•</Text>
                            <View style={styles.listText}>
                              <RichText text={criterion.text} />
                            </View>
                          </View>
                        ))}
                      </View>
                    ))}
                    <Text style={styles.label}>
                      Result
                      {entry.selfAssessment
                        ? ` · ${RESULT_LABEL[entry.selfAssessment.result]}`
                        : ""}
                    </Text>
                    <RichText
                      text={entry.selfAssessment?.resultText}
                      fallback="No self-assessment yet."
                    />
                    <Text style={styles.label}>
                      PM review
                      {entry.pmReview?.reviewer ? ` · ${entry.pmReview.reviewer.fullName}` : ""}
                      {entry.pmReview?.status === "REVIEWED" && entry.pmReview.score != null
                        ? ` · ${entry.pmReview.score}%`
                        : ""}
                    </Text>
                    <RichText
                      text={entry.pmReview?.status === "REVIEWED" ? entry.pmReview.comment : null}
                      fallback="Not reviewed yet."
                    />
                  </View>
                ))
              )}
            </View>
          );
        })}

        <View style={styles.section}>
          <View style={styles.sectionHeader} wrap={false}>
            <Text style={styles.sectionTitle}>Leadership team snapshot</Text>
          </View>
          <Text style={styles.label}>Line manager comment</Text>
          <RichText text={plan.lineManagerComment} fallback="Not added yet." />
          <Text style={styles.label}>Recommendation</Text>
          <RichText text={plan.recommendation} fallback="None." />
          <Text style={styles.label}>Employee feedback</Text>
          <RichText
            text={plan.employeeFeedbackAt ? plan.employeeFeedback : null}
            fallback="Not submitted."
          />
        </View>

        <View style={styles.footer} fixed>
          <Text>
            {plan.owner.fullName} · Impact Plan {plan.year} · Generated {generated}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export function planPdfFilename(plan: PdfPlan): string {
  const name = plan.owner.fullName
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return `impact-plan-${plan.year}-${name || "plan"}.pdf`;
}

/** Build the plan PDF in the browser and save it. */
export async function downloadPlanPdf(plan: PdfPlan): Promise<string> {
  const blob = await pdf(<PlanDocument plan={plan} />).toBlob();
  const filename = planPdfFilename(plan);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
