import "server-only";

import { prisma } from "@/lib/prisma";

/** Operational totals only. Never return student submissions, grades or lesson bodies. */
export async function getPlatformTenantDetail(id: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { id },
    select: {
      id: true, name: true, slug: true, type: true, status: true,
      plan: true, billingStatus: true, ownerName: true, ownerEmail: true,
      teachingLanguages: true, createdAt: true, updatedAt: true,
      memberships: {
        where: { role: "OWNER" }, take: 1,
        select: { status: true, userId: true, inviteEmail: true },
      },
      publicSite: { select: { publishedAt: true, updatedAt: true } },
    },
  });
  if (!tenant) return null;

  const [members, courses, classes, enrollments, assignments, submissions, lessonsCompleted, blogs, audit] = await Promise.all([
    prisma.tenantMembership.groupBy({ by: ["role", "status"], where: { tenantId: id }, _count: { _all: true } }),
    prisma.tenantCourse.groupBy({ by: ["publishedRevisionId"], where: { tenantId: id }, _count: { _all: true } }),
    prisma.tenantClass.groupBy({ by: ["status"], where: { tenantId: id }, _count: { _all: true } }),
    prisma.tenantEnrollment.groupBy({ by: ["status"], where: { tenantId: id }, _count: { _all: true } }),
    prisma.tenantAssignment.count({ where: { tenantId: id } }),
    prisma.tenantSubmission.count({ where: { tenantId: id } }),
    prisma.tenantLessonProgress.count({ where: { tenantId: id } }),
    prisma.tenantBlogPost.groupBy({ by: ["status"], where: { tenantId: id }, _count: { _all: true } }),
    prisma.tenantAuditEvent.findMany({
      where: { tenantId: id }, orderBy: { createdAt: "desc" }, take: 10,
      select: { id: true, action: true, reason: true, createdAt: true,
        actor: { select: { name: true, email: true } } },
    }),
  ]);

  const count = <T,>(rows: T[], predicate: (row: T) => boolean) =>
    rows.filter(predicate).reduce((sum, row) => sum + (row as { _count: { _all: number } })._count._all, 0);

  return {
    tenant,
    usage: {
      membersActive: count(members, (row) => row.status === "ACTIVE"),
      membersInvited: count(members, (row) => row.status === "INVITED"),
      admins: count(members, (row) => row.status === "ACTIVE" && (row.role === "OWNER" || row.role === "ADMIN")),
      teachers: count(members, (row) => row.status === "ACTIVE" && (row.role === "TEACHER" || (tenant.type === "PERSONAL" && row.role === "OWNER"))),
      students: count(members, (row) => row.status === "ACTIVE" && row.role === "STUDENT"),
      coursesDraft: count(courses, (row) => row.publishedRevisionId === null),
      coursesPublished: count(courses, (row) => row.publishedRevisionId !== null),
      classesActive: count(classes, (row) => row.status === "ACTIVE"),
      classesClosed: count(classes, (row) => row.status === "CLOSED"),
      enrollmentsActive: count(enrollments, (row) => row.status === "ACTIVE"),
      assignments, submissions, lessonsCompleted,
      postsDraft: count(blogs, (row) => row.status === "DRAFT"),
      postsPublished: count(blogs, (row) => row.status === "PUBLISHED"),
    },
    audit,
  };
}
