import "server-only";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { ActionError } from "@/lib/errors";
import { getSession } from "@/lib/session";

export type ActionResult = { error: string } | null;

export async function performAction(transition: (userId: string) => Promise<string | void>, { refresh = true } = {}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { error: "Your session has ended. Sign in to continue." };
  try {
    const destination = await transition(session.user.id);
    if (refresh) revalidatePath("/", "layout");
    if (destination) redirect(destination);
    return null;
  } catch (error) {
    if (error instanceof ActionError) return { error: error.message };
    if (error instanceof ZodError) return { error: error.issues[0]?.message ?? "Check the form and try again." };
    throw error;
  }
}
