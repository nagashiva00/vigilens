import { z } from "zod";
import { apiError, assertSameOrigin, privateHeaders } from "@/lib/api-errors";
import { ActionError } from "@/lib/errors";
import { getSession } from "@/lib/session";
import { startUpload } from "@/lib/services/uploads";
import { recordId } from "@/lib/validations/issue";

const input = z.object({
  communityId: recordId.nullable(),
  issueId: recordId.nullable(),
  purpose: z.enum(["ISSUE", "UPDATE", "PROOF", "AVATAR", "COMMUNITY"]),
  type: z.enum(["PHOTO", "VIDEO"]),
  draftKey: z.uuid(),
  bytes: z.number().int().positive(),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await getSession();
    if (!session) throw new ActionError(401, "Sign in to upload an attachment.");
    const { bytes, ...intent } = input.parse(await request.json());
    return Response.json(await startUpload({ ...intent, ownerId: session.user.id }, bytes), { headers: privateHeaders });
  } catch (error) {
    return apiError(error);
  }
}
