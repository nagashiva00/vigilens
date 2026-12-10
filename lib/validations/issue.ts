import { z } from "zod";
import { MAX_ISSUE_PHOTOS, MAX_ISSUE_VIDEOS } from "@/lib/constants";

export const severity = z.enum(["MINOR", "MODERATE", "MAJOR", "CRITICAL"]);
export const satisfaction = z.enum(["POOR", "FAIR", "GOOD", "GREAT", "EXCELLENT"]);
export const issueStatus = z.enum(["OPEN", "ACKNOWLEDGED", "IN_PROGRESS", "RESOLVED", "CLOSED", "NOT_ACTIONABLE"]);
export const recordId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/, "Invalid record identifier.");
const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);
export const coordinates = z.object({ lat, lng }).nullable();
export const issueDetails = z.object({
  description: z.string().trim().min(1, "Describe the issue.").max(4000),
  locationText: z.string().trim().min(1, "Enter the location.").max(180),
  coordinates,
});
export const uploadIds = z.array(recordId).max(MAX_ISSUE_PHOTOS + MAX_ISSUE_VIDEOS).refine(
  (ids) => new Set(ids).size === ids.length, "Each attachment can only be included once.",
);
export const newIssue = issueDetails.extend({ severity, requestKey: z.uuid(), uploadIds });
export const editedIssue = issueDetails.extend({ draftKey: z.uuid(), uploadIds, removedUploadIds: uploadIds });
export const commentText = z.string().trim().min(1, "Write a comment.").max(1800);
