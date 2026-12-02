import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient, type TenantMemberRole } from "@prisma/client";

const prisma = new PrismaClient();
const password = "LinguaCraft@2026";
const organizationSlug = "lingua-ha-noi-demo";

async function main() {
  const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
  if (!(["127.0.0.1", "localhost"].includes(databaseUrl.hostname) && databaseUrl.pathname === "/linguacraft_local")) {
    throw new Error("Test accounts may only be seeded into the local linguacraft_local database.");
  }

  const [platformAdmin, student, organization] = await Promise.all([
    prisma.user.findUnique({ where: { email: "teacher@linguacraft.local" } }),
    prisma.user.findUnique({ where: { email: "student@linguacraft.local" } }),
    prisma.tenant.findUnique({ where: { slug: organizationSlug } }),
  ]);
  if (!platformAdmin || !student || !organization || organization.type !== "ORGANIZATION") {
    throw new Error("Seed the base local demo users and Organization centre before adding test accounts.");
  }
  const allowedIds = new Set((process.env.PLATFORM_OWNER_USER_IDS ?? "").split(",").map((id) => id.trim()));
  if (!allowedIds.has(platformAdmin.id)) throw new Error("The demo platform admin is missing from PLATFORM_OWNER_USER_IDS.");
  for (const user of [platformAdmin, student]) {
    if (!user.enabled || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new Error(`The documented local password does not match ${user.email}; no account was changed.`);
    }
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const accounts: { email: string; name: string; role: TenantMemberRole }[] = [
    { email: "org-admin@linguacraft.local", name: "Admin Trung Tâm Demo", role: "ADMIN" },
    { email: "org-teacher@linguacraft.local", name: "Giáo Viên Trung Tâm Demo", role: "TEACHER" },
  ];
  let classReady = false;
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${organization.id} FOR UPDATE`;
    for (const account of accounts) {
      const user = await tx.user.upsert({
        where: { email: account.email },
        update: { name: account.name, role: "teacher", passwordHash, enabled: true, passwordMustChange: false },
        create: { email: account.email, name: account.name, role: "teacher", passwordHash, enabled: true, passwordMustChange: false },
      });
      await tx.tenantMembership.upsert({
        where: { tenantId_inviteEmail: { tenantId: organization.id, inviteEmail: account.email } },
        update: { userId: user.id, role: account.role, status: "ACTIVE", expiresAt: null },
        create: { tenantId: organization.id, userId: user.id, inviteEmail: account.email, role: account.role, status: "ACTIVE" },
      });
    }
    const [teacher, learner, course] = await Promise.all([
      tx.tenantMembership.findUnique({ where: { tenantId_inviteEmail: { tenantId: organization.id, inviteEmail: "org-teacher@linguacraft.local" } } }),
      tx.tenantMembership.findUnique({ where: { tenantId_inviteEmail: { tenantId: organization.id, inviteEmail: student.email } } }),
      tx.tenantCourse.findFirst({ where: { tenantId: organization.id, publishedRevisionId: { not: null } }, orderBy: { createdAt: "asc" } }),
    ]);
    if (!teacher || !learner || learner.status !== "ACTIVE") {
      throw new Error("The local demo needs an active Organization student before creating the teacher class.");
    }
    if (!course?.publishedRevisionId) {
      console.warn("Test accounts are ready. Publish an Organization course, then rerun this seed to create the teacher class.");
      return;
    }
    const className = "Lớp demo giáo viên LinguaCraft";
    let demoClass = await tx.tenantClass.findFirst({ where: { tenantId: organization.id, name: className } });
    if (!demoClass) {
      demoClass = await tx.tenantClass.create({ data: {
        tenantId: organization.id, courseId: course.id, courseRevisionId: course.publishedRevisionId,
        teacherMembershipId: teacher.id, name: className,
        description: "Lớp mẫu để kiểm tra luồng giáo viên và học sinh trong Organization.",
      } });
    } else if (demoClass.teacherMembershipId !== teacher.id || demoClass.status !== "ACTIVE") {
      demoClass = await tx.tenantClass.update({ where: { id: demoClass.id }, data: {
        teacherMembershipId: teacher.id, status: "ACTIVE", closedAt: null,
      } });
    }
    const enrollment = await tx.tenantEnrollment.findFirst({ where: {
      tenantId: organization.id, classId: demoClass.id, studentMembershipId: learner.id,
    } });
    if (!enrollment) {
      await tx.tenantEnrollment.create({ data: {
        tenantId: organization.id, classId: demoClass.id, studentMembershipId: learner.id,
      } });
    } else if (enrollment.status !== "ACTIVE") {
      await tx.tenantEnrollment.update({ where: { id: enrollment.id }, data: {
        status: "ACTIVE", leftAt: null, leaveReason: null,
      } });
    }
    classReady = true;
  });
  console.log(classReady
    ? "Local Organization Admin, Teacher, class and Student enrollment are ready."
    : "Local Organization Admin and Teacher test accounts are ready.");
}

main()
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
