import { z } from "zod";
import { apiError, assertSameOrigin, privateHeaders } from "@/lib/api-errors";
import { ActionError } from "@/lib/errors";
import { issueTitle } from "@/lib/issue-rules";
import { getSession } from "@/lib/session";
import { suggestIssues } from "@/lib/services/issue-queries";
import { recordId } from "@/lib/validations/issue";

const input = z.object({ communityId: recordId, description: z.string().trim().min(12).max(4000) });

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await getSession();
    if (!session) throw new ActionError(401, "Sign in to check for similar issues.");
    const { communityId, description } = input.parse(await request.json());
    const matches = await suggestIssues(session.user.id, communityId, description);
    return Response.json(matches.map(({ id, description, status, createdAt, _count }) => ({
      id, title: issueTitle(description), status, postedAt: createdAt.toISOString(), votes: _count.upvotes,
    })), { headers: privateHeaders });
  } catch (error) {
    return apiError(error);
  }
}
