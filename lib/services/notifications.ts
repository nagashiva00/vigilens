import "server-only";
import { getPrisma } from "@/lib/prisma";

export function listNotifications(userId: string) {
  return getPrisma().notification.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
  });
}

export async function markNotificationRead(userId: string, notificationId: string) {
  await getPrisma().notification.updateMany({
    where: { id: notificationId, userId, readAt: null },
    data: { readAt: new Date() },
  });
}
