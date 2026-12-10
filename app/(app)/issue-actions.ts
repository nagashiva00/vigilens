"use server";

import { z } from "zod";
import { performAction, type ActionResult } from "@/lib/action-result";
import { ActionError } from "@/lib/errors";
import { issueTitle } from "@/lib/issue-rules";
import { getSession } from "@/lib/session";
import { reviseIssueEstimate, setIssueStatus, submitIssueFeedback } from "@/lib/services/issue-lifecycle";
import { suggestIssues } from "@/lib/services/issue-queries";
import {
  addIssueComment, appendIssueUpdate, changeIssueComment, createIssue, deleteOpenIssue,
  editIssue, setIssueSeverity, setIssueUpvote,
} from "@/lib/services/issues";
import { reportIssue, reviewDuplicate, reviewIssueReport, suggestDuplicate, unhideIssue } from "@/lib/services/moderation";
import {
  commentText, editedIssue, issueStatus, newIssue, recordId, satisfaction, severity, uploadIds,
} from "@/lib/validations/issue";

const reason = z.string().trim().min(1, "Enter a reason.").max(1200);
const optionalNote = z.string().trim().max(4000);
const draftKey = z.uuid();
const isoDate = z.iso.datetime().transform((date) => new Date(date));

function reportFields(form: FormData) {
  const lat = form.get("lat");
  const lng = form.get("lng");
  const coordinatePair = lat || lng ? {
    lat: typeof lat === "string" && lat.trim() ? Number(lat) : NaN,
    lng: typeof lng === "string" && lng.trim() ? Number(lng) : NaN,
  } : null;
  return { description: form.get("description"), locationText: form.get("locationText"), coordinates: coordinatePair };
}

function uploaded(form: FormData) {
  return uploadIds.parse(form.getAll("uploadId"));
}

export async function createIssueAction(communityId: string, form: FormData) {
  let issueId = "";
  const failure = await performAction(async (userId) => {
    const fields = newIssue.parse({
      ...reportFields(form),
      severity: form.get("severity"), requestKey: form.get("draftKey"), uploadIds: form.getAll("uploadId"),
    });
    issueId = await createIssue(userId, communityId, fields);
  }, { refresh: false });
  return failure ?? { issueId };
}

export async function editIssueAction(issueId: string, revision: string, _: ActionResult, form: FormData) {
  return performAction(async (userId) => editIssue(userId, issueId, isoDate.parse(revision), editedIssue.parse({
    ...reportFields(form), draftKey: form.get("draftKey"), uploadIds: form.getAll("uploadId"), removedUploadIds: form.getAll("removedUploadId"),
  })));
}

export async function deleteIssueAction(issueId: string, revision: string) {
  return performAction(async (userId) => `/communities/${await deleteOpenIssue(userId, issueId, isoDate.parse(revision))}`);
}

export async function appendUpdateAction(issueId: string, _: ActionResult, form: FormData) {
  return performAction(async (userId) => appendIssueUpdate(
    userId, issueId, optionalNote.min(1, "Write an update.").parse(form.get("content")),
    draftKey.parse(form.get("draftKey")), uploaded(form),
  ));
}

export async function toggleUpvoteAction(issueId: string, desired: boolean) {
  return performAction(async (userId) => { await setIssueUpvote(userId, issueId, desired); });
}

export async function rateSeverityAction(issueId: string, _: ActionResult, form: FormData) {
  return performAction(async (userId) => setIssueSeverity(userId, issueId, severity.parse(form.get("severity"))));
}

export async function addCommentAction(issueId: string, _: ActionResult, form: FormData) {
  return performAction(async (userId) => addIssueComment(userId, issueId, commentText.parse(form.get("content"))));
}

export async function editCommentAction(commentId: string, _: ActionResult, form: FormData) {
  return performAction(async (userId) => changeIssueComment(userId, commentId, commentText.parse(form.get("content"))));
}

export async function deleteCommentAction(commentId: string) {
  return performAction(async (userId) => changeIssueComment(userId, commentId, null));
}

export async function changeIssueStatusAction(issueId: string, expected: string, _: ActionResult, form: FormData) {
  return performAction(async (userId) => setIssueStatus(userId, issueId, {
    expected: issueStatus.parse(expected),
    next: z.enum(["ACKNOWLEDGED", "IN_PROGRESS", "RESOLVED", "NOT_ACTIONABLE"]).parse(form.get("next")),
    note: optionalNote.parse(form.get("note") ?? ""),
    estimate: form.get("estimate") ? isoDate.parse(form.get("estimate")) : null,
    draftKey: draftKey.parse(form.get("draftKey")),
    uploadIds: z.array(recordId).max(5, "Use up to five proof photos.").parse(uploaded(form)),
  }));
}

export async function reviseEstimateAction(issueId: string, _: ActionResult, form: FormData) {
  return performAction(async (userId) => reviseIssueEstimate(userId, issueId, isoDate.parse(form.get("estimate")), optionalNote.parse(form.get("note") ?? "")));
}

export async function rateResolutionAction(attemptId: string, _: ActionResult, form: FormData) {
  return performAction(async (userId) => submitIssueFeedback(userId, attemptId, {
    level: satisfaction.parse(form.get("satisfaction")),
    comment: z.string().trim().max(1200).parse(form.get("comment") ?? "") || null,
  }));
}

export async function flagResolutionAction(attemptId: string, _: ActionResult, form: FormData) {
  return performAction(async (userId) => submitIssueFeedback(userId, attemptId, { reason: reason.parse(form.get("reason")) }));
}

export async function reportIssueAction(issueId: string, _: ActionResult, form: FormData) {
  return performAction(async (userId) => reportIssue(userId, issueId, z.enum(["SPAM", "OFFENSIVE_MALICIOUS", "IRRELEVANT", "UNVERIFIABLE"]).parse(form.get("reason"))));
}

export async function reviewReportAction(reportId: string, _: ActionResult, form: FormData) {
  return performAction(async (userId) => { await reviewIssueReport(userId, reportId, z.enum(["hide", "dismiss"]).parse(form.get("decision")) === "hide"); });
}

export async function unhideIssueAction(issueId: string) {
  return performAction(async (userId) => unhideIssue(userId, issueId));
}

export async function suggestDuplicateAction(issueId: string, _: ActionResult, form: FormData) {
  return performAction(async (userId) => suggestDuplicate(userId, issueId, recordId.parse(form.get("targetId"))));
}

export async function reviewDuplicateAction(suggestionId: string, _: ActionResult, form: FormData) {
  return performAction(async (userId) => {
    const merge = z.enum(["merge", "dismiss"]).parse(form.get("decision")) === "merge";
    await reviewDuplicate(userId, suggestionId, merge, merge ? reason.parse(form.get("reason")) : "");
  });
}

export async function findPossibleDuplicates(communityId: string, description: string) {
  const session = await getSession();
  if (!session) return [];
  try {
    const results = await suggestIssues(session.user.id, recordId.parse(communityId), z.string().max(4000).parse(description));
    return results.map(({ id, description, status, createdAt, _count }) => ({
      id, title: issueTitle(description), status, postedAt: createdAt.toISOString(), votes: _count.upvotes,
    }));
  } catch (error) {
    if (error instanceof ActionError || error instanceof z.ZodError) return [];
    throw error;
  }
}
