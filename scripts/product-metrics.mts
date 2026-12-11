import { config } from "dotenv";
import { Pool } from "pg";

config({ path: ".env.local", quiet: true });

const [startDate, observationDate, acknowledgeHours] = process.argv.slice(2);
const cohortStart = new Date(startDate);
const observedAt = new Date(observationDate);
const acknowledgementLimit = Number(acknowledgeHours);

if (!Number.isFinite(cohortStart.getTime()) || !Number.isFinite(observedAt.getTime()) || cohortStart >= observedAt ||
  !Number.isSafeInteger(acknowledgementLimit) || acknowledgementLimit < 1 || acknowledgementLimit > 8760) {
  throw new Error("Provide a cohort start, a later observation date, and the acknowledgment limit in hours (1–8760).");
}

const connectionString = process.env.METRICS_DATABASE_URL || process.env.DATABASE_URL;
if (!connectionString) throw new Error("Set METRICS_DATABASE_URL or DATABASE_URL.");
const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 12_000 });

try {
  const { rows } = await pool.query(`
    WITH cohort AS (
      SELECT id, "communityId", "reporterId", "createdAt"
      FROM "Issue"
      WHERE "createdAt" >= $1::timestamp AND "createdAt" < $2::timestamp
        AND "deletedAt" IS NULL AND "mergedIntoId" IS NULL AND NOT "isHidden"
    ), first_transitions AS (
      SELECT i.id, i."createdAt",
        min(h."changedAt") FILTER (WHERE h."toStatus" = 'ACKNOWLEDGED') AS first_acknowledgment,
        min(h."changedAt") FILTER (WHERE h."toStatus" = 'RESOLVED') AS first_resolution
      FROM cohort i
      LEFT JOIN "IssueStatusHistory" h ON h."issueId" = i.id AND h."changedAt" <= $2::timestamp
      GROUP BY i.id, i."createdAt"
    ), reporters AS (
      SELECT "reporterId", count(*) AS reports FROM cohort GROUP BY "reporterId"
    ), active_communities AS (
      SELECT c.id, EXISTS (
        SELECT 1 FROM "CommunityMembership" m WHERE m."communityId" = c.id AND m.role = 'ADMIN'
          AND m."lastVisitedAt" BETWEEN $2::timestamp - interval '30 days' AND $2::timestamp
      ) AS has_active_admin
      FROM "Community" c WHERE NOT c."isArchived" AND c."createdAt" <= $2::timestamp
    ), latest_attempt AS (
      SELECT DISTINCT ON (a."issueId") a.id, i."communityId"
      FROM "Attempt" a JOIN cohort i ON i.id = a."issueId"
      WHERE a."resolvedAt" <= $2::timestamp ORDER BY a."issueId", a."attemptNumber" DESC
    ), satisfaction AS (
      SELECT c.name AS community, count(r.id)::int AS ratings,
        round(avg(array_position(ARRAY['POOR', 'FAIR', 'GOOD', 'GREAT', 'EXCELLENT'], r.level::text)), 2) AS average_rating
      FROM "Community" c
      LEFT JOIN latest_attempt a ON a."communityId" = c.id
      LEFT JOIN "SatisfactionRating" r ON r."attemptId" = a.id AND r."updatedAt" <= $2::timestamp
      WHERE EXISTS (SELECT 1 FROM cohort i WHERE i."communityId" = c.id)
      GROUP BY c.id, c.name
    )
    SELECT
      (SELECT jsonb_build_object('metThreshold', count(*) FILTER (WHERE first_acknowledgment <= "createdAt" + $3 * interval '1 hour'),
        'eligible', count(*)) FROM first_transitions WHERE "createdAt" + $3 * interval '1 hour' <= $2::timestamp) AS acknowledgement,
      (SELECT jsonb_build_object('resolved', count(first_resolution), 'eligible', count(*), 'medianHours',
        round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (first_resolution - "createdAt")) / 3600))::numeric, 2))
        FROM first_transitions) AS resolution,
      (SELECT jsonb_build_object('withRecentAdmin', count(*) FILTER (WHERE has_active_admin), 'eligible', count(*)) FROM active_communities) AS communities,
      (SELECT jsonb_build_object('returningReporters', count(*) FILTER (WHERE reports >= 2), 'eligible', count(*)) FROM reporters) AS reporters,
      (SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY community), '[]'::jsonb) FROM satisfaction s) AS satisfaction
  `, [cohortStart, observedAt, acknowledgementLimit]);
  console.log(JSON.stringify({ cohortStart, observedAt, acknowledgementLimit, ...rows[0] }, null, 2));
} finally {
  await pool.end();
}
