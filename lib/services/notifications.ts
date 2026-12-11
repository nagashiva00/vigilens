import "server-only";
import { getPrisma } from "@/lib/prisma";
import { visibleIssueWhere } from "@/lib/services/issue-queries";

export async function listNotifications(userId: string) {
  const db = getPrisma();
  const notifications = await db.notification.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
  });
  const issueIds = notifications.flatMap((item) => item.issueId ? [item.issueId] : []);
  const communityIds = [...new Set(notifications.map((item) => item.communityId))];
  const [issueLinks, communityLinks] = await Promise.all([
    db.issue.findMany({ where: { ...visibleIssueWhere(userId), id: { in: issueIds } }, select: { id: true } }),
    db.community.findMany({
      where: {
        id: { in: communityIds },
        OR: [
          { isArchived: false, memberships: { some: { userId } } },
          { isArchived: true, archiveReaders: { some: { userId } } },
          { isArchived: false, joinMode: "APPROVAL" },
        ],
      },
      select: { id: true },
    }),
  ]);
  const issues = new Set(issueLinks.map(({ id }) => id));
  const communities = new Set(communityLinks.map(({ id }) => id));
  return notifications.map((item) => {
    const base = `/communities/${item.communityId}`;
    const href = item.issueId ? (issues.has(item.issueId) ? `${base}/issues/${item.issueId}` : null)
      : communities.has(item.communityId) ? base : null;
    return { ...item, href };
  });
}

export async function markNotificationRead(userId: string, notificationId: string) {
  await getPrisma().notification.updateMany({
    where: { id: notificationId, userId, readAt: null },
    data: { readAt: new Date() },
  });
}
