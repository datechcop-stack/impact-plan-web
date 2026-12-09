"use client";

import { FieldHeading, FormattedText } from "@/components/ui/formatted-text";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/toast";
import { AdminShell } from "@/components/layout/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { PlanPageSkeleton } from "@/components/ui/skeleton";
import { StateView } from "@/components/ui/state-view";
import { EntryObjectivesView } from "@/features/plan/entry-objectives-view";
import type { ObjectiveView } from "@/features/plan/objectives";
import { UserPicker } from "@/components/ui/user-picker";
import { apiFetch } from "@/lib/api/client";
import {
  COMPONENT_META,
  statusBadgeVariant,
  statusLabel,
  type ComponentType,
  type PlanStatus,
} from "@/lib/plan";

type AdminPlanDetail = {
  id: string;
  year: number;
  status: PlanStatus;
  finalScore: number | null;
  lineManagerComment: string | null;
  recommendation: string | null;
  employeeFeedback: string | null;
  employeeFeedbackAt: string | null;
  revisionOpen: boolean;
  adminUnlocked?: boolean;
  lmCommentReopenedAt?: string | null;
  createdAt: string;
  lockedAt: string | null;
  submittedAt: string | null;
  owner: {
    id: string;
    fullName: string;
    email: string;
    jobTitle: string | null;
    lineManager: { fullName: string } | null;
  };
  components: Array<{
    id: string;
    type: ComponentType;
    enabled: boolean;
    weight: number;
    lockState: "LOCKED" | "UNLOCKED";
    entries: Array<{
      id: string;
      title: string;
      objectives: ObjectiveView[];
      dueDate: string;
      manager: { id: string; fullName: string };
      selfAssessment: {
        result: "ACHIEVED" | "PARTLY" | "NOT";
        resultText: string;
      } | null;
      pmReview: {
        score: number | null;
        comment: string | null;
        status: string;
        reopenedAt?: string | null;
        reviewer?: { id: string; fullName: string } | null;
      } | null;
    }>;
  }>;
  changeLogs: Array<{
    id: string;
    action: string;
    createdAt: string;
    actor: { fullName: string } | null;
  }>;
};

export function AdminPlanDetailClient() {
  const params = useParams<{ id: string }>();
  const planId = params.id;
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDeleteEntryId, setConfirmDeleteEntryId] = useState<string | null>(null);
  const [removingComponent, setRemovingComponent] = useState<ComponentType | null>(null);
  const [removeTarget, setRemoveTarget] = useState<ComponentType | "">("");
  const [removeEntries, setRemoveEntries] = useState<"MOVE" | "DELETE">("MOVE");

  const planQuery = useQuery({
    queryKey: ["admin-plan", planId],
    queryFn: () => apiFetch<AdminPlanDetail>(`/admin/plans/${planId}`),
  });

  const lockMutation = useMutation({
    mutationFn: () => apiFetch(`/admin/plans/${planId}/lock`, { method: "POST", json: {} }),
    onSuccess: async () => {
      toast.success("Plan locked", "The owner can no longer edit this plan.");
      await queryClient.invalidateQueries({ queryKey: ["admin-plan", planId] });
      await queryClient.invalidateQueries({ queryKey: ["admin-plans"] });
    },
  });

  const unlockMutation = useMutation({
    mutationFn: () => apiFetch(`/admin/plans/${planId}/unlock`, { method: "POST", json: {} }),
    onSuccess: async () => {
      toast.success("Plan unlocked", "The owner can now edit this plan at its current stage.");
      await queryClient.invalidateQueries({ queryKey: ["admin-plan", planId] });
      await queryClient.invalidateQueries({ queryKey: ["admin-plans"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-edit-requests"] });
    },
  });

  const reopenMutation = useMutation({
    mutationFn: () => apiFetch(`/admin/plans/${planId}/reopen`, { method: "POST", json: {} }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-plan", planId] });
      await queryClient.invalidateQueries({ queryKey: ["admin-plans"] });
    },
  });

  const reopenPmReviewMutation = useMutation({
    mutationFn: (entryId: string) =>
      apiFetch(`/admin/plans/${planId}/entries/${entryId}/reopen-pm-review`, {
        method: "POST",
        json: {},
      }),
    onSuccess: async () => {
      toast.success(
        "PM review reopened",
        "The project manager can edit the score and comment, then resubmit.",
      );
      await queryClient.invalidateQueries({ queryKey: ["admin-plan", planId] });
      await queryClient.invalidateQueries({ queryKey: ["admin-plans"] });
    },
    onError: (error) => {
      toast.error("Could not reopen PM review", error.message);
    },
  });

  const reopenLmCommentMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/plans/${planId}/reopen-lm-comment`, { method: "POST", json: {} }),
    onSuccess: async () => {
      toast.success(
        "Line manager comment reopened",
        "The line manager can edit the comment, then finalize again.",
      );
      await queryClient.invalidateQueries({ queryKey: ["admin-plan", planId] });
      await queryClient.invalidateQueries({ queryKey: ["admin-plans"] });
    },
    onError: (error) => {
      toast.error("Could not reopen comment", error.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: true }>(`/admin/plans/${planId}`, { method: "DELETE", json: {} }),
    onSuccess: async () => {
      toast.success("Plan deleted", "The impact plan was removed. An archived copy is kept.");
      await queryClient.invalidateQueries({ queryKey: ["admin-plans"] });
      router.push("/admin/plans");
    },
    onError: (error) => {
      toast.error("Delete failed", error.message);
    },
  });

  const removeComponentMutation = useMutation({
    mutationFn: (input: {
      type: ComponentType;
      targetType: ComponentType;
      entries: "MOVE" | "DELETE";
    }) =>
      apiFetch(`/admin/plans/${planId}/components/${input.type}/remove`, {
        method: "POST",
        json: { targetType: input.targetType, entries: input.entries },
      }),
    onSuccess: async (_data, input) => {
      toast.success(
        `${COMPONENT_META[input.type].label} removed`,
        `Its weight moved to ${COMPONENT_META[input.targetType].label}.${
          input.entries === "MOVE" ? " Its projects moved with their scores." : ""
        }`,
      );
      setRemovingComponent(null);
      setRemoveTarget("");
      setRemoveEntries("MOVE");
      await queryClient.invalidateQueries({ queryKey: ["admin-plan", planId] });
      await queryClient.invalidateQueries({ queryKey: ["admin-plans"] });
    },
    onError: (error) => {
      toast.error("Could not remove section", error.message);
    },
  });

  const deleteEntryMutation = useMutation({
    mutationFn: (entryId: string) =>
      apiFetch(`/admin/plans/${planId}/entries/${entryId}`, { method: "DELETE", json: {} }),
    onSuccess: async () => {
      toast.success("Project deleted", "It was removed from the plan. An archived copy is kept.");
      setConfirmDeleteEntryId(null);
      await queryClient.invalidateQueries({ queryKey: ["admin-plan", planId] });
      await queryClient.invalidateQueries({ queryKey: ["admin-plans"] });
    },
    onError: (error) => {
      toast.error("Could not delete project", error.message);
    },
  });

  const downloadPdfMutation = useMutation({
    mutationFn: async (data: AdminPlanDetail) => {
      const { downloadPlanPdf } = await import("@/features/admin/plan-pdf");
      return downloadPlanPdf(data);
    },
    onSuccess: (filename) => toast.success("PDF ready", `Downloaded ${filename}`),
    onError: (error) => toast.error("Could not create PDF", error.message),
  });

  const reassignManagerMutation = useMutation({
    mutationFn: ({ entryId, managerId }: { entryId: string; managerId: string }) =>
      apiFetch(`/admin/plans/${planId}/entries/${entryId}/manager`, {
        method: "PATCH",
        json: { managerId },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-plan", planId] });
    },
  });

  if (planQuery.isLoading) {
    return (
      <AdminShell active="plans">
        <PlanPageSkeleton />
      </AdminShell>
    );
  }

  if (planQuery.isError || !planQuery.data) {
    return (
      <AdminShell active="plans">
        <StateView
          state="error"
          title="Plan not found"
          description="This plan may have been removed, or you need to sign in as admin."
        />
        <Link href="/admin/plans" className="mt-4 inline-block text-sm font-semibold text-accent">
          ← Back to plans
        </Link>
      </AdminShell>
    );
  }

  const plan = planQuery.data;
  const adminUnlocked = Boolean(plan.adminUnlocked);
  const activeComponents = plan.components.filter((component) => component.enabled);
  const isUnlocked =
    plan.status === "UNLOCKED" || plan.status === "PARTLY_UNLOCKED" || adminUnlocked;
  const canLock = plan.status === "DRAFT" || isUnlocked;
  const canUnlock = plan.status !== "DRAFT" && plan.status !== "UNLOCKED" && !adminUnlocked;
  const canReopen = plan.status === "FINALIZED";

  return (
    <AdminShell active="plans">
      <Link href="/admin/plans" className="text-sm font-semibold text-accent">
        ← Impact plans
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-extrabold text-navy">{plan.owner.fullName}</h1>
            <Badge variant={statusBadgeVariant(plan.status)}>{statusLabel(plan.status)}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">
            {plan.year} · {plan.owner.jobTitle ?? plan.owner.email}
            {plan.owner.lineManager ? ` · Line manager: ${plan.owner.lineManager.fullName}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => downloadPdfMutation.mutate(plan)}
            loading={downloadPdfMutation.isPending}
            loadingText="Preparing PDF…"
          >
            Download PDF
          </Button>
          {canLock ? (
            <Button
              onClick={() => lockMutation.mutate()}
              disabled={lockMutation.isPending}
              loading={lockMutation.isPending}
              loadingText="Locking…"
            >
              Lock plan
            </Button>
          ) : null}
          {canUnlock ? (
            <Button
              variant="secondary"
              onClick={() => unlockMutation.mutate()}
              disabled={unlockMutation.isPending}
              loading={unlockMutation.isPending}
              loadingText="Unlocking…"
            >
              {plan.status === "PARTLY_UNLOCKED" ? "Unlock whole plan" : "Unlock plan"}
            </Button>
          ) : null}
          {canReopen ? (
            <Button
              variant="secondary"
              onClick={() => reopenMutation.mutate()}
              disabled={reopenMutation.isPending}
              loading={reopenMutation.isPending}
              loadingText="Reopening…"
            >
              Reopen all for rescoring
            </Button>
          ) : null}
          {canReopen ? (
            <Button
              variant="secondary"
              onClick={() => reopenLmCommentMutation.mutate()}
              disabled={reopenLmCommentMutation.isPending}
              loading={reopenLmCommentMutation.isPending}
              loadingText="Reopening…"
            >
              Reopen line manager comment
            </Button>
          ) : null}
          {confirmDelete ? (
            <>
              <Button
                variant="danger"
                loading={deleteMutation.isPending}
                loadingText="Deleting…"
                onClick={() => deleteMutation.mutate()}
              >
                Confirm delete
              </Button>
              <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              Delete plan
            </Button>
          )}
        </div>
      </div>

      {(lockMutation.isError ||
        unlockMutation.isError ||
        reopenMutation.isError ||
        deleteMutation.isError) && (
        <p className="mt-3 text-sm text-danger">
          {
            (
              (lockMutation.error ??
                unlockMutation.error ??
                reopenMutation.error ??
                deleteMutation.error) as Error
            ).message
          }
        </p>
      )}
      {isUnlocked ? (
        <p className="mt-3 rounded-lg bg-accent-soft px-4 py-3 text-sm text-navy">
          {adminUnlocked
            ? `Unlocked by an admin at the ${statusLabel(plan.status).toLowerCase()} stage. ${plan.owner.fullName.split(" ")[0]} can edit goals and self-assessment results until you lock it again.`
            : `${plan.owner.fullName.split(" ")[0]} can edit ${plan.status === "PARTLY_UNLOCKED" ? "the unlocked sections of " : ""}this plan until you lock it again.`}
        </p>
      ) : null}
      {plan.lmCommentReopenedAt && plan.status === "IN_REVIEW" ? (
        <p className="mt-3 rounded-lg bg-warning-soft px-4 py-3 text-sm text-navy">
          Line manager comment reopened {new Date(plan.lmCommentReopenedAt).toLocaleDateString()}.{" "}
          {plan.owner.lineManager?.fullName ?? "The line manager"} can edit the comment and
          recommendation, then finalize the plan again.
        </p>
      ) : null}
      {plan.revisionOpen ? (
        <p className="mt-3 text-sm text-navy">
          This plan is open for rescoring. Project managers can update scores and comments. The line
          manager can update the comment and recommendation, then finalize again.
        </p>
      ) : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="space-y-4">
          {plan.components
            .filter((component) => component.enabled)
            .map((component) => {
              const meta = COMPONENT_META[component.type];
              return (
                <Card key={component.id}>
                  <div className="flex items-center justify-between gap-3">
                    <CardTitle>{meta.label}</CardTitle>
                    <div className="flex items-center gap-2 text-xs text-muted">
                      <span>{component.weight}%</span>
                      <Badge variant={meta.badge}>{component.lockState}</Badge>
                      {activeComponents.length > 1 && removingComponent !== component.type ? (
                        <Button
                          variant="link"
                          className="text-xs text-danger"
                          onClick={() => {
                            setRemovingComponent(component.type);
                            setRemoveTarget(
                              activeComponents.find((c) => c.type !== component.type)?.type ?? "",
                            );
                            setRemoveEntries("MOVE");
                          }}
                        >
                          Remove section
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  {removingComponent === component.type ? (
                    <div className="mt-3 space-y-3 rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm">
                      <p className="font-semibold text-navy">Remove {meta.label} from this plan</p>
                      <label className="block">
                        <span className="text-xs font-semibold text-muted">
                          Move its {component.weight}% weight to
                        </span>
                        <select
                          className="mt-1 h-10 w-full rounded-lg border border-border bg-white px-3 text-sm"
                          value={removeTarget}
                          onChange={(event) => setRemoveTarget(event.target.value as ComponentType)}
                        >
                          {activeComponents
                            .filter((c) => c.type !== component.type)
                            .map((c) => (
                              <option key={c.type} value={c.type}>
                                {COMPONENT_META[c.type].label} ({c.weight}% →{" "}
                                {c.weight + component.weight}%)
                              </option>
                            ))}
                        </select>
                      </label>
                      {component.entries.length > 0 ? (
                        <fieldset className="space-y-1">
                          <legend className="text-xs font-semibold text-muted">
                            Its {component.entries.length}{" "}
                            {component.entries.length === 1 ? "project" : "projects"}
                          </legend>
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`remove-entries-${component.type}`}
                              checked={removeEntries === "MOVE"}
                              onChange={() => setRemoveEntries("MOVE")}
                            />
                            Move to the same section, keeping self-assessments and PM scores
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`remove-entries-${component.type}`}
                              checked={removeEntries === "DELETE"}
                              onChange={() => setRemoveEntries("DELETE")}
                            />
                            Delete them (an archived copy is kept)
                          </label>
                        </fieldset>
                      ) : null}
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={!removeTarget}
                          loading={removeComponentMutation.isPending}
                          loadingText="Removing…"
                          onClick={() =>
                            removeTarget &&
                            removeComponentMutation.mutate({
                              type: component.type,
                              targetType: removeTarget,
                              entries: removeEntries,
                            })
                          }
                        >
                          Remove section
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setRemovingComponent(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : null}
                  {component.entries.length === 0 ? (
                    <StateView
                      className="mt-3"
                      state="empty"
                      size="compact"
                      title="No entries yet"
                      description="This component has no entries on the plan."
                    />
                  ) : (
                    <ul className="mt-4 space-y-4">
                      {component.entries.map((entry) => (
                        <li
                          key={entry.id}
                          className="border-t border-border pt-4 first:border-0 first:pt-0"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="font-semibold text-navy">{entry.title}</p>
                            {confirmDeleteEntryId === entry.id ? (
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <span className="text-xs text-danger">
                                  {component.entries.length === 1 && plan.status !== "DRAFT"
                                    ? "This is the only project in this section, so the plan score can't be completed without it."
                                    : "Removes the project, its self-assessment and PM review. An archived copy is kept."}
                                </span>
                                <Button
                                  variant="danger"
                                  size="sm"
                                  loading={
                                    deleteEntryMutation.isPending &&
                                    deleteEntryMutation.variables === entry.id
                                  }
                                  loadingText="Deleting…"
                                  onClick={() => deleteEntryMutation.mutate(entry.id)}
                                >
                                  Confirm delete
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setConfirmDeleteEntryId(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            ) : (
                              <Button
                                variant="link"
                                className="text-xs text-danger"
                                onClick={() => setConfirmDeleteEntryId(entry.id)}
                              >
                                Delete project
                              </Button>
                            )}
                          </div>
                          <EntryObjectivesView
                            className="mt-2"
                            compact
                            objectives={entry.objectives}
                          />
                          <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
                            <div>
                              <p className="text-xs font-semibold text-muted">Project manager</p>
                              <UserPicker
                                className="mt-1"
                                value={entry.manager.id}
                                selectedLabel={entry.manager.fullName}
                                excludeUserId={plan.owner.id}
                                placeholder="Reassign manager…"
                                onChange={(managerId) =>
                                  reassignManagerMutation.mutate({ entryId: entry.id, managerId })
                                }
                              />
                            </div>
                            <p className="text-xs text-muted">
                              Due {new Date(entry.dueDate).toLocaleDateString()}
                            </p>
                          </div>
                          {entry.selfAssessment ? (
                            <div className="mt-3">
                              <FieldHeading>
                                Result · {entry.selfAssessment.result.replaceAll("_", " ")}
                              </FieldHeading>
                              <FormattedText
                                className="mt-1 text-navy"
                                text={entry.selfAssessment.resultText}
                              />
                            </div>
                          ) : null}
                          {entry.pmReview?.status === "REVIEWED" || entry.pmReview?.reopenedAt ? (
                            <div className="mt-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <FieldHeading>
                                  PM review
                                  {entry.pmReview.reviewer
                                    ? ` · ${entry.pmReview.reviewer.fullName}`
                                    : ""}{" "}
                                  ·{" "}
                                  {entry.pmReview.score != null ? `${entry.pmReview.score}%` : "—"}
                                </FieldHeading>
                                {entry.pmReview.status === "REVIEWED" &&
                                (plan.status === "LOCKED" ||
                                  plan.status === "IN_REVIEW" ||
                                  plan.status === "FINALIZED") ? (
                                  <Button
                                    variant="link"
                                    className="text-xs"
                                    loading={
                                      reopenPmReviewMutation.isPending &&
                                      reopenPmReviewMutation.variables === entry.id
                                    }
                                    loadingText="Reopening…"
                                    onClick={() => reopenPmReviewMutation.mutate(entry.id)}
                                  >
                                    Reopen PM review
                                  </Button>
                                ) : entry.pmReview.reopenedAt &&
                                  entry.pmReview.status !== "REVIEWED" ? (
                                  <Badge variant="warning">Reopened · awaiting resubmission</Badge>
                                ) : null}
                              </div>
                              {entry.pmReview.comment ? (
                                <FormattedText className="mt-1" text={entry.pmReview.comment} />
                              ) : null}
                            </div>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              );
            })}

          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Leadership team snapshot</CardTitle>
                <p className="mt-1 text-xs text-muted">
                  Use this when presenting year-end results to LT. It is also in the PDF.
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold uppercase text-muted">Impact plan score</p>
                <p className="mt-1 text-3xl font-extrabold text-navy">
                  {plan.finalScore != null ? `${plan.finalScore}%` : "Not finalized"}
                </p>
              </div>
            </div>
            <div className="mt-5 grid gap-5 border-t border-border pt-4 md:grid-cols-3">
              <div>
                <FieldHeading>Line manager comment</FieldHeading>
                <FormattedText
                  className="mt-1 text-navy"
                  text={plan.lineManagerComment}
                  fallback="Not added yet."
                />
              </div>
              <div>
                <FieldHeading>Recommendation</FieldHeading>
                <FormattedText
                  className="mt-1 text-navy"
                  text={plan.recommendation}
                  fallback="None."
                />
              </div>
              <div>
                <FieldHeading>Employee feedback</FieldHeading>
                <FormattedText
                  className="mt-1 text-navy"
                  text={plan.employeeFeedbackAt ? plan.employeeFeedback : null}
                  fallback="Not submitted."
                />
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardTitle>Summary</CardTitle>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Email</dt>
                <dd className="text-right text-navy">{plan.owner.email}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Created</dt>
                <dd className="text-right text-navy">
                  {new Date(plan.createdAt).toLocaleDateString()}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Locked</dt>
                <dd className="text-right text-navy">
                  {plan.lockedAt ? new Date(plan.lockedAt).toLocaleDateString() : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Submitted</dt>
                <dd className="text-right text-navy">
                  {plan.submittedAt ? new Date(plan.submittedAt).toLocaleDateString() : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Final score</dt>
                <dd className="text-right font-semibold text-navy">
                  {plan.finalScore != null ? `${plan.finalScore}%` : "—"}
                </dd>
              </div>
            </dl>
          </Card>

          <Card>
            <CardTitle>Recent activity</CardTitle>
            {plan.changeLogs.length === 0 ? (
              <StateView
                className="mt-3"
                state="empty"
                size="compact"
                title="No activity yet"
                description="Changes to this plan will show up here."
              />
            ) : (
              <ul className="mt-3 space-y-3 text-sm">
                {plan.changeLogs.map((log) => (
                  <li key={log.id}>
                    <p className="font-semibold text-navy">
                      {log.action.replaceAll("_", " ").toLowerCase()}
                    </p>
                    <p className="text-xs text-muted">
                      {log.actor?.fullName ?? "System"} · {new Date(log.createdAt).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </AdminShell>
  );
}
