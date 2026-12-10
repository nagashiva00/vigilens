"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { ActionError } from "@/lib/errors";
import { getAuth } from "@/lib/auth";
import { getSession } from "@/lib/session";
import {
  cancelJoinRequest, createCommunity, decideJoinRequest, joinOpenCommunity, joinWithInvite,
  requestMembership, updateInvite,
} from "@/lib/services/communities";
import { communityDetails, inviteCode, joinNote, newCommunity } from "@/lib/validations/community";
import { markNotificationRead } from "@/lib/services/notifications";
import {
  changeCommunityRole, editCommunity, leaveCommunity, proposeDissolvePoll, removeMember, voteOnDissolvePoll,
} from "@/lib/services/governance";

type Result = { error: string } | null;

async function perform(transition: (userId: string) => Promise<string | void>): Promise<Result> {
  const session = await getSession();
  if (!session) return { error: "Your session has ended. Sign in to continue." };
  try {
    const destination = await transition(session.user.id);
    revalidatePath("/", "layout");
    if (destination) redirect(destination);
    return null;
  } catch (error) {
    if (error instanceof ActionError) return { error: error.message };
    if (error instanceof z.ZodError) return { error: error.issues[0]?.message ?? "Check the form and try again." };
    throw error;
  }
}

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
  return perform(async () => {
    const name = z.string().trim().min(1, "Enter a name.").max(100).parse(form.get("name"));
    await getAuth().api.updateUser({ headers: await headers(), body: { name } });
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
