"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { performAction as perform, type ActionResult as Result } from "@/lib/action-result";
import { ActionError } from "@/lib/errors";
import { getAuth } from "@/lib/auth";
import { getSession } from "@/lib/session";
import {
  cancelJoinRequest, createCommunity, decideJoinRequest, joinOpenCommunity, joinWithInvite,
  requestMembership, updateInvite,
} from "@/lib/services/communities";
import { communityDetails, inviteCode, joinNote, newCommunity } from "@/lib/validations/community";
import { markNotificationRead } from "@/lib/services/notifications";
import { updateProfile } from "@/lib/services/profile";
import { recordId } from "@/lib/validations/issue";
import {
  changeCommunityRole, editCommunity, leaveCommunity, proposeDissolvePoll, removeMember, voteOnDissolvePoll, updateCommunityPhoto,
} from "@/lib/services/governance";

export async function createCommunityAction(_: Result, form: FormData) {
  return perform(async (userId) => {
    const data = newCommunity.parse({
      name: form.get("name"), description: form.get("description"),
      typeTag: form.get("typeTag"), joinMode: form.get("joinMode"),
    });
    const { id } = await createCommunity(userId, data);
    return `/communities/${id}`;
  });
}

export async function joinInviteAction(_: Result, form: FormData) {
  return perform(async (userId) => {
    const id = await joinWithInvite(userId, inviteCode.parse(form.get("code")));
    return `/communities/${id}`;
  });
}

export async function joinOpenAction(communityId: string) {
  return perform(async (userId) => `/communities/${await joinOpenCommunity(userId, communityId)}`);
}

export async function requestJoinAction(communityId: string, _: Result, form: FormData) {
  return perform(async (userId) => requestMembership(userId, communityId, joinNote.parse(form.get("note"))));
}

export async function cancelJoinAction(communityId: string) {
  return perform(async (userId) => cancelJoinRequest(userId, communityId));
}

export async function reviewJoinAction(requestId: string, _: Result, form: FormData) {
  return perform(async (userId) => {
    const choice = z.enum(["approve", "reject"]).parse(form.get("decision"));
    await decideJoinRequest(userId, requestId, choice === "approve");
  });
}

export async function updateInviteAction(communityId: string, generate: boolean) {
  return perform(async (userId) => updateInvite(userId, communityId, generate));
}

export async function readNotificationAction(notificationId: string) {
  return perform(async (userId) => markNotificationRead(userId, notificationId));
}

export async function updateProfileAction(_: Result, form: FormData) {
  return perform(async (userId) => {
    const name = z.string().trim().min(1, "Enter a name.").max(100).parse(form.get("name"));
    const [id] = z.array(recordId).max(1).parse(form.getAll("uploadId"));
    const photo = id ? { id, draftKey: z.uuid().parse(form.get("draftKey")) }
      : form.get("removePhoto") === "on" ? null : undefined;
    await updateProfile(userId, name, photo);
  });
}

export async function revokeDeviceAction(sessionId: string) {
  return perform(async () => {
    const active = await getSession();
    if (!active) throw new ActionError(401, "Your session has ended.");
    if (sessionId === active.session.id) {
      throw new ActionError(400, "Use Sign out to end your current session.");
    }
    const requestHeaders = await headers();
    const sessions = await getAuth().api.listSessions({ headers: requestHeaders });
    const session = sessions.find(({ id }) => id === sessionId);
    if (session) await getAuth().api.revokeSession({ headers: requestHeaders, body: { token: session.token } });
  });
}

export async function editCommunityAction(communityId: string, _: Result, form: FormData) {
  return perform(async (userId) => editCommunity(userId, communityId, communityDetails.parse({
    name: form.get("name"), description: form.get("description"), typeTag: form.get("typeTag"),
  })));
}

export async function updateCommunityPhotoAction(communityId: string, _: Result, form: FormData) {
  return perform(async (userId) => {
    const [id] = z.array(recordId).max(1).parse(form.getAll("uploadId"));
    if (!id && form.get("removePhoto") !== "on") throw new ActionError(400, "Choose a photo or select remove.");
    await updateCommunityPhoto(userId, communityId, id ? { id, draftKey: z.uuid().parse(form.get("draftKey")) } : null);
  });
}

function successorFrom(form: FormData) {
  return z.string().max(128).parse(form.get("successorId") ?? "") || undefined;
}

export async function leaveCommunityAction(communityId: string, _: Result, form: FormData) {
  return perform(async (userId) => {
    await leaveCommunity(userId, communityId, successorFrom(form));
    return "/communities";
  });
}

export async function setRoleAction(communityId: string, targetId: string, role: "MEMBER" | "ADMIN", _: Result, form: FormData) {
  return perform(async (userId) => changeCommunityRole(userId, communityId, targetId, role, successorFrom(form)));
}

export async function removeMemberAction(communityId: string, targetId: string, _: Result, form: FormData) {
  return perform(async (userId) => {
    const reason = z.string().trim().min(1, "Enter a reason.").max(500).parse(form.get("reason"));
    await removeMember(userId, communityId, targetId, reason);
  });
}

export async function proposeDissolveAction(communityId: string) {
  return perform(async (userId) => proposeDissolvePoll(userId, communityId));
}

export async function voteOnDissolveAction(communityId: string, pollId: string, _: Result, form: FormData) {
  return perform(async (userId) => {
    const choice = z.enum(["YES", "NO"]).parse(form.get("vote"));
    await voteOnDissolvePoll(userId, communityId, pollId, choice);
  });
}
