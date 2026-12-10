import { apiError, assertSameOrigin, privateHeaders } from "@/lib/api-errors";
import { ActionError } from "@/lib/errors";
import { getSession } from "@/lib/session";
import { verifyUpload } from "@/lib/services/uploads";
import { recordId } from "@/lib/validations/issue";

export async function POST(request: Request, { params }: RouteContext<"/api/uploads/[uploadId]/verify">) {
  try {
    assertSameOrigin(request);
    const session = await getSession();
    if (!session) throw new ActionError(401, "Sign in to verify an attachment.");
    const { uploadId } = await params;
    const ready = await verifyUpload(session.user.id, recordId.parse(uploadId));
    return Response.json({ ready }, { status: ready ? 200 : 202, headers: privateHeaders });
  } catch (error) {
    return apiError(error);
  }
}
