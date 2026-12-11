import { revalidatePath } from "next/cache";
import { apiError, assertSameOrigin, privateHeaders } from "@/lib/api-errors";
import { ActionError } from "@/lib/errors";
import { recordCommunityVisit } from "@/lib/services/communities";
import { getSession } from "@/lib/session";
import { recordId } from "@/lib/validations/issue";

export async function POST(request: Request, { params }: { params: Promise<{ communityId: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await getSession();
    if (!session) throw new ActionError(401, "Sign in to record a community visit.");
    await recordCommunityVisit(session.user.id, recordId.parse((await params).communityId));
    revalidatePath("/communities");
    return new Response(null, { status: 204, headers: privateHeaders });
  } catch (error) {
    return apiError(error);
  }
}
