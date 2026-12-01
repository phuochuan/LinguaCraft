/* Business workflows for the local LinguaCraft UI preview. */
window.createLinguaBusiness = function (ctx) {
  "use strict";
  const {
    tenant,
    escape: e,
    icon,
    button: btn,
    header,
    badge,
    empty,
    stats,
    tableWrap,
    form,
    input,
    openDialog,
    closeDialog,
    toast,
  } = ctx;
  const $ = (s) => document.querySelector(s);
  const id = () =>
    globalThis.crypto?.randomUUID?.() ||
    `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const now = () => new Date().toISOString();
  const future = (days) => new Date(Date.now() + days * 86400000).toISOString();
  const date = (value) =>
    value
      ? new Date(value).toLocaleString("vi-VN", {
          dateStyle: "short",
          timeStyle: "short",
        })
      : "—";
  const money = (value) => `${Number(value).toLocaleString("vi-VN")}đ`;
  const roleNames = {
    owner: "Chủ workspace",
    admin: "Quản trị viên",
    teacher: "Giáo viên",
    accountant: "Kế toán",
    student: "Học viên",
  };
  const labels = {
    active: "Đang hoạt động",
    archived: "Đã lưu trữ",
    withdrawn: "Đã rút lớp",
    invited: "Chờ chấp nhận",
    expired: "Đã hết hạn",
    revoked: "Đã thu hồi",
    suspended: "Tạm dừng",
    removed: "Đã rời",
    submitted: "Chờ chấm",
    draft: "Chưa nộp",
    graded: "Đã chấm",
    returned: "Cần làm lại",
    closed: "Đã kết thúc",
    published: "Đã xuất bản",
    trialing: "Dùng thử",
    past_due: "Chậm thanh toán",
    restricted: "Chỉ xem",
    canceled: "Đã hủy",
    scheduled: "Theo lịch",
    completed: "Đã hoàn thành",
  };
  const tag = (status) =>
    badge(
      labels[status] || status,
      ["invited", "submitted", "past_due", "returned"].includes(status)
        ? "orange"
        : ["expired", "revoked", "removed", "closed"].includes(status)
          ? "grey"
          : "",
    );
  const limits = () => ({
    ...ctx.plans[tenant().plan],
    teachers:
      tenant().type === "personal" ? 1 : ctx.plans[tenant().plan].teachers,
  });
  const actor = () =>
    tenant().members.find(
      (m) => m.id === tenant().viewerId && m.status === "active",
    );
  const role = () => actor()?.role;
  const managers = () => ["owner", "admin"].includes(role());
  const teacher = () => ["owner", "admin", "teacher"].includes(role());
  const canClass = (c) =>
    Boolean(
      c &&
      (managers() || (role() === "teacher" && c.teacherId === actor()?.id)),
    );
  const classes = () =>
    tenant().classes.filter((c) =>
      role() === "student" ? enrolled(c.id, actor()?.id) : canClass(c),
    );
  const enrolled = (classId, memberId) =>
    tenant().enrollments.some(
      (n) =>
        n.classId === classId &&
        n.memberId === memberId &&
        n.status === "active",
    );
  const classOf = (classId) => tenant().classes.find((c) => c.id === classId);
  const memberOf = (memberId) =>
    tenant().members.find((m) => m.id === memberId);
  const courseOf = (courseId) =>
    tenant().courses.find((c) => c.id === courseId);
  const count = (r) =>
    new Set(
      tenant()
        .members.filter((m) => m.status === "active" && m.role === r)
        .map((m) => m.id),
    ).size;
  const activeClasses = () =>
    tenant().classes.filter((c) => c.status === "active").length;
  const teachingSeats = () => count("owner") + count("teacher");
  const allowedPages = () =>
    role() === "accountant"
      ? ["tuition", "audit"]
      : role() === "teacher"
        ? [
            "overview",
            "classes",
            "courses",
            "assignments",
            "schedule",
            "ai",
            "audit",
          ]
        : role() === "student"
          ? []
          : [
              "overview",
              "classes",
              "courses",
              "assignments",
              "schedule",
              "members",
              "tuition",
              "branches",
              "plans",
              "branding",
              "leads",
              "ai",
              "audit",
              "architecture",
            ];
  let memberTab = "people",
    courseTab = "private",
    search = "",
    currentLesson = null;
  let platformPage = "overview",
    centreQuery = "",
    centreType = "all",
    centreStatus = "all";
  const platformNav = [
    ["overview", "Tổng quan nền tảng", "grid"],
    ["centres", "Tất cả centre", "branch"],
    ["plans", "Gói & hợp đồng", "credit"],
    ["audit", "Nhật ký nền tảng", "shield"],
  ];
  const platformMode = () => ctx.scope().portal === "platform";
  const centreTypeName = (t) =>
    t.type === "organization" ? "Organization" : "Personal Centre";
  let selfLearning = { completed: [] };
  try {
    selfLearning =
      JSON.parse(localStorage.getItem("linguacraft.self-learning.v1")) ||
      selfLearning;
  } catch {
    /* browser memory fallback */
  }
  if (!Array.isArray(selfLearning.completed)) selfLearning = { completed: [] };
  selfLearning.users ||= {};
  const selfState = () =>
    (selfLearning.users[actor()?.email || "independent-demo"] ||= {
      completed: [],
    });
  const catalog = [
    {
      id: "system-hsk1",
      name: "HSK 1 · Nền tảng tiếng Trung",
      level: "HSK 1",
      revision: 1,
    },
    {
      id: "system-speaking",
      name: "Giao tiếp · Chào hỏi mỗi ngày",
      level: "HSK 2",
      revision: 1,
    },
  ];

  function prepare() {
    ctx.getTenants().forEach((t) => {
      if (t.businessVersion !== 2) {
        t.members.forEach((m) => {
          if (m.status === "invited") m.expiresAt = future(7);
        });
        t.classes.forEach((c) => {
          c.teacherId =
            t.members.find((m) => m.name === c.teacher)?.id || "owner";
        });
        const students = t.members.filter(
          (m) => m.role === "student" && m.status === "active",
        );
        let cursor = 0;
        t.enrollments = t.classes.flatMap((c) => {
          const selected = students.slice(cursor, cursor + c.students);
          cursor += c.students;
          return selected.map((m) => ({
            id: id(),
            classId: c.id,
            memberId: m.id,
            status: "active",
            joinedAt: now(),
            progress: m.id === "s0" ? 35 : c.progress,
          }));
        });
        const old = t.assignments || [];
        t.tasks = t.classes.map((c, i) => ({
          id: `task-${c.id}`,
          classId: c.id,
          title: [
            "Chào hỏi và giới thiệu bản thân",
            "Luyện nghe · Cuộc sống hằng ngày",
            "Ôn từ vựng cuối tuần",
          ][i % 3],
          deadline: future(3),
          allowLate: true,
          maxAttempts: 2,
          revision: 1,
          xp: 50,
        }));
        t.submissions = t.tasks.flatMap((task, i) => {
          const studentsInClass = t.enrollments.filter(
            (n) => n.classId === task.classId,
          );
          return studentsInClass.slice(0, 3).map((n, j) => {
            const saved = old.find(
              (a) =>
                a.className === classOfFor(t, task.classId)?.name &&
                a.student === t.members.find((m) => m.id === n.memberId)?.name,
            );
            return {
              id: id(),
              taskId: task.id,
              memberId: n.memberId,
              status:
                j === 0
                  ? saved?.grade != null
                    ? "graded"
                    : "submitted"
                  : "draft",
              attempt: 1,
              text: j === 0 ? "你好！我叫明安。我喜欢学习中文。" : "",
              grade: saved?.grade ?? null,
              feedback: saved?.feedback || "",
              revisions: [],
              submittedAt: j === 0 ? now() : null,
              awarded: false,
            };
          });
        });
        t.sessions = t.classes.map((c) => ({
          id: `session-${c.id}`,
          classId: c.id,
          start: future(1),
          status: "scheduled",
          attendance: {},
          charge: "undecided",
          reason: "",
        }));
        t.invoices = students.slice(0, 3).map((m, i) => ({
          id: `invoice-${i}`,
          memberId: m.id,
          label: "Học phí tháng 12 · Theo dõi minh họa",
          amount: 2000000,
          credit: 0,
          payments:
            i === 0
              ? [
                  {
                    id: id(),
                    amount: 800000,
                    reference: "DEMO-001",
                    at: now(),
                  },
                ]
              : [],
          adjustments: [],
        }));
        t.billing = {
          status: "active",
          mode: "full",
          periodEnd: future(30),
          invoices: [],
        };
        t.ai = { limit: t.plan === "free" ? 5 : 30, consumed: 0, jobs: [] };
        t.learningEvents = [];
        t.sitePublished = false;
        t.businessVersion = 2;
      }
      t.viewerId ||= "owner";
      t.courses.forEach((c) => {
        c.source ||= "private";
        c.revision ||= 1;
        c.chapters ||= [
          {
            id: id(),
            title: "Chương 1 · Làm quen",
            lessons:
              c.lessons === 0
                ? []
                : [
                    {
                      id: id(),
                      title: "Chào hỏi và giới thiệu bản thân",
                      text: "你好！我叫明安。",
                      required: true,
                    },
                  ],
          },
        ];
      });
      t.classes.forEach((c) => {
        c.teacherId ||=
          t.members.find((m) => m.name === c.teacher)?.id || "owner";
        c.students = t.enrollments.filter(
          (n) => n.classId === c.id && n.status === "active",
        ).length;
      });
    });
  }
  function classOfFor(t, classId) {
    return t.classes.find((c) => c.id === classId);
  }
  function deny(message) {
    toast(message);
    return false;
  }
  function canWrite({ billing = false } = {}) {
    if (!actor())
      return deny(
        "Tư cách thành viên đã bị tạm dừng. Chọn tài khoản demo còn hoạt động.",
      );
    if (tenant().status !== "active")
      return deny(
        tenant().status === "archived"
          ? "Centre đã được lưu trữ. Platform Owner có thể kích hoạt lại; dữ liệu cũ vẫn được giữ."
          : "Workspace đang tạm khóa. Kích hoạt lại trong cổng nền tảng demo.",
      );
    if (!billing && tenant().billing.mode === "read_only")
      return deny(
        "Gói đang ở chế độ chỉ xem. Chủ workspace có thể xử lý trong Gói dịch vụ.",
      );
    return true;
  }
  function requireRole(test, message, options) {
    return test
      ? canWrite(options)
      : deny(message || "Vai trò này không có quyền thực hiện thao tác.");
  }
  function commit(text, message = "Đã lưu thay đổi minh họa.") {
    ctx.log(text);
    ctx.persist();
    if ($("#dialog").open) closeDialog();
    ctx.render();
    toast(message);
  }
  const tabs = (items, selected, action) =>
    `<div class="tabs">${items.map(([key, title]) => btn(e(title), action, `data-key="${key}" aria-pressed="${selected === key}"`, selected === key ? "active" : "secondary")).join("")}</div>`;
  const selectField = (label, name, items, value, extra = "") =>
    `<label class="field">${label}<select name="${name}" ${extra}>${items.map(([key, text]) => `<option value="${e(key)}" ${String(key) === String(value) ? "selected" : ""}>${e(text)}</option>`).join("")}</select></label>`;
  const notice = (text) => `<div class="notice">${text}</div>`;
  const contentTitle = (title) =>
    `<div class="panel-head"><h2>${title}</h2></div>`;
  const teacherOptions = () =>
    tenant()
      .members.filter(
        (m) => ["teacher", "owner"].includes(m.role) && m.status === "active",
      )
      .map((m) => [m.id, m.name]);
  const classOptions = () =>
    classes()
      .filter((c) => c.status === "active")
      .map((c) => [c.id, c.name]);
  function usedBar(label, used, max, note) {
    return `<div class="usage-item"><div><strong>${label}</strong><span>${used} / ${max}</span></div><progress max="${Math.max(max, used, 1)}" value="${used}" aria-label="${label}: ${used} trên ${max}"></progress><p>${note}</p></div>`;
  }

  function overview() {
    const visible = classes(),
      pending = submissionsForTeacher().filter((s) => s.status === "submitted");
    return (
      header(
        `Chào ${e(actor()?.name.split(" ").slice(-1)[0] || "bạn")}, cùng bắt đầu ngày dạy học!`,
        `${e(tenant().name)} · ${role() === "teacher" ? "Chỉ các lớp bạn được phân công" : "Tổng quan hoạt động giảng dạy"}`,
        teacher() ? btn(`${icon("plus")} Tạo bài tập`, "b-new-task") : "",
      ) +
      `<section class="teaching-summary"><div><span class="eyebrow">VÒNG DẠY – HỌC</span><h2>Từ lớp đầu tiên đến phản hồi đầu tiên.</h2><p>${count("student")} học viên hoạt động · ${visible.filter((c) => c.status === "active").length} lớp đang mở · ${pending.length} bài chờ phản hồi.</p></div>${managers() ? btn("Mời học viên", "invite", "", "secondary") : btn("Xem lịch giảng dạy", "nav", 'data-page="schedule"', "secondary")}</section>` +
      stats([
        [
          "Học viên trong lớp",
          new Set(
            tenant()
              .enrollments.filter(
                (n) =>
                  visible.some((c) => c.id === n.classId) &&
                  n.status === "active",
              )
              .map((n) => n.memberId),
          ).size,
          "Đếm người học duy nhất",
          "users",
        ],
        ["Bài cần chấm", pending.length, "Đã nộp, chờ phản hồi", "check"],
        [
          "Lớp đang mở",
          visible.filter((c) => c.status === "active").length,
          role() === "teacher"
            ? "Theo phân công của bạn"
            : `Hạn mức ${limits().classes} lớp`,
          "class",
        ],
        [
          "Vòng phản hồi hoàn tất",
          submissionsForTeacher().filter((s) => s.status === "graded").length,
          "Số bài đã chấm",
          "chart",
        ],
      ]) +
      `<div class="grid-main"><section class="panel">${contentTitle("Bài tập cần chấm")}${submissionRows(pending)}</section><section class="panel">${contentTitle("Việc tiếp theo")}${[
        ["1", "Tạo lớp và chọn khóa học", "classes"],
        ["2", "Ghi danh học viên", "members"],
        ["3", "Giao bài và phản hồi", "assignments"],
      ]
        .filter((x) => allowedPages().includes(x[2]))
        .map(
          ([n, title, key]) =>
            `<div class="next-step"><span>${n}</span><div><strong>${title}</strong><p>${key === "members" ? "Tham gia workspace và ghi danh là hai bước riêng." : "Tiếp tục ngay trong không gian giảng dạy."}</p></div>${btn("Mở", "nav", `data-page="${key}"`, "ghost")}</div>`,
        )
        .join(
          "",
        )}${notice("Dữ liệu mẫu có thể chỉnh sửa. Đổi tài khoản demo để xem quyền và lớp thay đổi.")}</section></div><section class="panel section-space">${contentTitle("Lớp học của bạn")}${classTable(visible)}</section>`
    );
  }
  function classTable(items) {
    return !items.length
      ? empty(
          "Chưa có lớp phù hợp",
          "Tạo lớp mới hoặc nhờ quản trị viên phân công lớp cho bạn.",
        )
      : tableWrap(
          `<table><thead><tr><th>Lớp học</th><th>Giáo viên</th><th>Ghi danh</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>${items.map((c) => `<tr><td><strong>${e(c.name)}</strong><small>${e(courseOf(c.courseId)?.name || "Chưa chọn khóa")}</small></td><td>${e(memberOf(c.teacherId)?.name || c.teacher)}</td><td>${tenant().enrollments.filter((n) => n.classId === c.id && n.status === "active").length} học viên</td><td>${tag(c.status)}</td><td>${btn("Quản lý lớp", "class-detail", `data-id="${e(c.id)}"`, "ghost")}</td></tr>`).join("")}</tbody></table>`,
        );
  }
  function classList() {
    const visible = classes().filter((c) =>
      c.name.toLowerCase().includes(search.toLowerCase()),
    );
    return (
      header(
        "Lớp học",
        "Dùng lại cấu trúc khóa học, lịch và bài tập của codebase; bổ sung ghi danh và phân công theo centre.",
        managers()
          ? btn(`${icon("plus")} Tạo lớp học`, "new-class")
          : badge("Chỉ lớp được phân công", "grey"),
      ) +
      `<label class="business-search field">Tìm lớp<input type="search" id="business-search" value="${e(search)}" placeholder="Nhập tên lớp…"></label><section class="panel">${classTable(visible)}</section>`
    );
  }
  function classDetail(classId) {
    const c = classOf(classId);
    if (!canClass(c)) return deny("Bạn chưa được phân công lớp này.");
    const rows = tenant().enrollments.filter((n) => n.classId === c.id);
    openDialog(
      e(c.name),
      `${e(memberOf(c.teacherId)?.name || c.teacher)} · ${e(c.schedule)}`,
      `<div class="inline">${tag(c.status)}${badge(courseOf(c.courseId)?.name || "Chưa chọn khóa", "grey")}</div><div class="section-space">${rows.length ? tableWrap(`<table><thead><tr><th>Học viên</th><th>Ghi danh</th><th>Tiến độ</th><th>Thao tác</th></tr></thead><tbody>${rows.map((n) => `<tr><td>${e(memberOf(n.memberId)?.name || "Thành viên cũ")}</td><td>${tag(n.status)}</td><td>${n.progress || 0}%</td><td>${managers() && c.status === "active" && n.status === "active" ? btn("Rút khỏi lớp", "b-withdraw", `data-id="${e(n.id)}"`, "ghost") : "—"}</td></tr>`).join("")}</tbody></table>`) : empty("Lớp chưa có học viên", "Membership không tự động ghi danh vào lớp.")}</div><div class="dialog-actions">${managers() && c.status === "active" ? btn("Ghi danh", "b-enroll", `data-id="${e(c.id)}"`, "secondary") + btn("Phân công giáo viên", "b-assign-teacher", `data-id="${e(c.id)}"`, "secondary") : ""}${managers() ? btn(c.status === "active" ? "Kết thúc lớp" : "Mở lại lớp", "toggle-class", `data-id="${e(c.id)}"`, "secondary") : ""}</div><p class="small muted section-space">Rút lớp giữ lịch sử bài nộp và điểm. Đóng lớp chặn ghi danh mới.</p>`,
    );
  }

  function membersView() {
    return (
      header(
        "Thành viên & ghi danh",
        "Một người có thể học nhiều lớp; số learner seats chỉ tính membership hoạt động duy nhất.",
        btn(`${icon("plus")} Mời thành viên`, "invite"),
      ) +
      tabs(
        [
          ["people", "Thành viên"],
          ["invites", "Lời mời"],
          ["enrollments", "Ghi danh"],
          ["roles", "Phân quyền"],
        ],
        memberTab,
        "b-member-tab",
      ) +
      (memberTab === "roles"
        ? notice(
            "Teacher chỉ dạy/chấm trong lớp được phân công. Owner quản lý gói; Accountant quản lý học phí. Bản mẫu mô phỏng quyền trong trình duyệt.",
          ) +
          tableWrap(
            `<table><thead><tr><th>Hành động</th><th>Owner / Admin</th><th>Teacher</th><th>Accountant</th><th>Student</th></tr></thead><tbody>${[
              ["Thành viên, phân công", "Có", "Không", "Không", "Không"],
              [
                "Dạy, giao và chấm bài",
                "Trong workspace",
                "Lớp được giao",
                "Không",
                "Không",
              ],
              ["Học / nộp bài", "Không", "Không", "Không", "Đã ghi danh"],
              ["Học phí", "Có", "Không", "Có", "Khoản của mình"],
              ["Đổi gói SaaS", "Chỉ Owner", "Không", "Không", "Không"],
            ]
              .map(
                (row) => `<tr>${row.map((v) => `<td>${v}</td>`).join("")}</tr>`,
              )
              .join("")}</tbody></table>`,
          )
        : memberTab === "enrollments"
          ? `<section class="panel">${contentTitle("Học viên trong từng lớp")}${
              tenant().enrollments.length
                ? tableWrap(
                    `<table><thead><tr><th>Học viên</th><th>Lớp</th><th>Trạng thái</th><th>Tiến độ</th></tr></thead><tbody>${tenant()
                      .enrollments.map(
                        (n) =>
                          `<tr><td>${e(memberOf(n.memberId)?.name)}</td><td>${e(classOf(n.classId)?.name)}</td><td>${tag(n.status)}</td><td>${n.progress || 0}%</td></tr>`,
                      )
                      .join("")}</tbody></table>`,
                  )
                : empty("Chưa có ghi danh", "Mở một lớp rồi chọn Ghi danh.")
            }</section>`
          : `<section class="panel">${tableWrap(
              `<table><thead><tr><th>Thành viên</th><th>Vai trò</th><th>Trạng thái</th><th>${memberTab === "invites" ? "Hết hạn" : "Lớp đang học"}</th><th>Thao tác</th></tr></thead><tbody>${
                tenant()
                  .members.filter((m) =>
                    memberTab === "invites"
                      ? m.status !== "active" && m.role !== "owner"
                      : !["invited", "expired", "revoked"].includes(m.status),
                  )
                  .map(
                    (m) =>
                      `<tr><td><strong>${e(m.name)}</strong><small>${e(m.email)}</small></td><td>${e(roleNames[m.role])}</td><td>${tag(m.status)}</td><td>${memberTab === "invites" ? date(m.expiresAt) : tenant().enrollments.filter((n) => n.memberId === m.id && n.status === "active").length}</td><td><div class="inline">${m.status === "invited" ? btn("Chấp nhận demo", "b-accept-invite", `data-id="${e(m.id)}"`, "ghost") + btn("Cho hết hạn", "b-expire-invite", `data-id="${e(m.id)}"`, "ghost") + btn("Thu hồi", "b-revoke-invite", `data-id="${e(m.id)}"`, "ghost") : ["expired", "revoked"].includes(m.status) ? btn("Gửi lại demo", "b-resend-invite", `data-id="${e(m.id)}"`, "ghost") : m.role !== "owner" ? btn(m.status === "active" ? "Tạm dừng" : "Kích hoạt", "b-member-status", `data-id="${e(m.id)}"`, "ghost") : badge("Owner cuối cùng", "grey")}</div></td></tr>`,
                  )
                  .join("") ||
                '<tr><td colspan="5">Chưa có lời mời trong workspace này.</td></tr>'
              }</tbody></table>`,
            )}</section>`) +
      notice(
        "Lời mời chưa chấp nhận chưa chiếm seat. Chấp nhận kiểm tra lại quota; sau đó Owner ghi danh vào từng lớp. Không gửi email thật.",
      )
    );
  }

  function submissionsForTeacher() {
    return tenant().submissions.filter((s) =>
      canClass(classOf(tenant().tasks.find((t) => t.id === s.taskId)?.classId)),
    );
  }
  function submissionRows(rows) {
    return rows.length
      ? rows
          .map((s) => {
            const t = tenant().tasks.find((t) => t.id === s.taskId);
            return `<article class="assignment-row"><span class="assignment-mark">${icon("book")}</span><div><h3>${e(t?.title)}</h3><p>${e(memberOf(s.memberId)?.name)} · ${e(classOf(t?.classId)?.name)}</p><div class="inline">${tag(s.status)}${badge(`Lần ${s.attempt}`, "grey")}${s.grade !== null ? badge(`${s.grade}/10`) : ""}</div></div>${btn(s.status === "submitted" ? "Chấm bài" : "Chi tiết", "grade", `data-id="${e(s.id)}"`, "secondary")}</article>`;
          })
          .join("")
      : empty(
          "Chưa có bài nộp phù hợp",
          "Bài được nộp sẽ vào hàng chờ của giáo viên phụ trách.",
        );
  }
  function assignments() {
    const tasks = tenant().tasks.filter((t) => canClass(classOf(t.classId)));
    return (
      header(
        "Bài tập & phản hồi",
        "Theo dõi trọn vòng giao bài → nộp bài → phản hồi → làm lại.",
        btn(`${icon("plus")} Giao bài tập`, "b-new-task"),
      ) +
      `<div class="cards">${tasks.map((t) => `<article class="panel task-card"><div class="inline">${badge("Đã giao")}${badge(`v${t.revision}`, "grey")}</div><h2>${e(t.title)}</h2><p>${e(classOf(t.classId)?.name)}</p><p class="small">Hạn: ${date(t.deadline)}<br>${t.allowLate ? "Cho phép nộp muộn" : "Không nhận bài muộn"} · Tối đa ${t.maxAttempts} lần</p><p class="small">${tenant().submissions.filter((s) => s.taskId === t.id && s.status !== "draft").length}/${tenant().submissions.filter((s) => s.taskId === t.id).length} học viên đã nộp</p></article>`).join("") || empty("Chưa giao bài", "Tạo lớp và ghi danh trước khi giao bài đầu tiên.")}</div><section class="panel section-space">${contentTitle("Bài nộp theo lớp phụ trách")}${submissionRows(submissionsForTeacher())}</section>`
    );
  }
  function gradeDialog(submissionId) {
    const s = tenant().submissions.find((s) => s.id === submissionId),
      t = tenant().tasks.find((t) => t.id === s?.taskId);
    if (!s || !t || !canClass(classOf(t.classId)))
      return deny("Bài nộp không nằm trong lớp bạn phụ trách.");
    const canGrade = ["submitted", "graded"].includes(s.status);
    openDialog(
      e(t.title),
      `${e(memberOf(s.memberId)?.name)} · Lần ${s.attempt} · ${e(classOf(t.classId)?.name)}`,
      `<div class="inline">${tag(s.status)}${badge(`Hạn ${date(t.deadline)}`, "grey")}</div><blockquote class="submission-content">${e(s.text || "Học viên chưa nộp nội dung.")}</blockquote>${canGrade ? form("b-grade-form", `<input type="hidden" name="submissionId" value="${e(s.id)}">${input("Điểm / 10", "grade", "number", `min="0" max="10" step="0.5" value="${s.grade ?? ""}"`)}<label class="field">Nhận xét<textarea name="feedback" required maxlength="1000">${e(s.feedback)}</textarea></label>${s.revisions.length ? input("Lý do sửa điểm", "reason") : ""}<label class="checkline"><input type="checkbox" name="reassign"> Yêu cầu làm lại (giữ lịch sử, không cấp XP ở lần phản hồi này)</label>`) : notice("Chỉ chấm bài đã nộp. Học viên cần hoàn tất bài hoặc nộp lại trước.")}${s.revisions.length ? `<section class="section-space"><h3>Lịch sử phản hồi</h3>${s.revisions.map((r) => `<div class="detail-row"><div><strong>${r.score}/10 · ${e(r.actor)}</strong><p>${e(r.feedback)}${r.reason ? ` · Lý do: ${e(r.reason)}` : ""}</p></div><span>${date(r.at)}</span></div>`).join("")}</section>` : ""}`,
    );
  }

  function coursesView() {
    return (
      header(
        "Khóa học & học liệu",
        "Kế thừa Course → Chapter → Lesson. Phân biệt nội dung hệ thống và nội dung workspace.",
        btn(`${icon("plus")} Tạo khóa học`, "new-course"),
      ) +
      tabs(
        [
          ["private", "Khóa của workspace"],
          ["catalog", "Catalog dùng chung"],
        ],
        courseTab,
        "b-course-tab",
      ) +
      (courseTab === "catalog"
        ? notice(
            "Catalog mẫu của nền tảng · Chọn dùng mẫu để tạo bản riêng, lưu nguồn và revision. Đây là nội dung minh họa.",
          ) +
          `<div class="cards">${catalog.map((c) => `<article class="panel task-card"><div class="course-glyph">学</div>${badge("Platform catalog", "grey")}<h2>${e(c.name)}</h2><p>${c.level} · Revision ${c.revision}</p>${btn("Dùng mẫu trong workspace", "b-use-catalog", `data-id="${c.id}"`)}</article>`).join("")}</div>`
        : `<div class="cards">${
            tenant()
              .courses.map(
                (c) =>
                  `<article class="panel task-card"><div class="course-glyph">${e(c.glyph || "学")}</div><div class="inline">${tag(c.status)}${badge(`v${c.revision}`, "grey")}</div><h2>${e(c.name)}</h2><p>${c.chapters.length} chương · ${c.chapters.reduce((n, ch) => n + ch.lessons.length, 0)} bài học</p><p class="small muted">${c.origin ? "Bản riêng từ catalog, không tự cập nhật" : "Nội dung riêng của workspace"}</p>${btn("Chương & bài học", "course-detail", `data-id="${e(c.id)}"`, "secondary")}</article>`,
              )
              .join("") ||
            empty(
              "Chưa có khóa học",
              "Tạo khóa đầu tiên hoặc dùng mẫu từ catalog.",
            )
          }</div>`)
    );
  }
  function courseDialog(courseId) {
    const c = courseOf(courseId);
    if (!c || !teacher()) return deny("Không có quyền sửa học liệu.");
    openDialog(
      e(c.name),
      `${c.origin ? "Bản riêng từ catalog" : "Nội dung workspace"} · Revision ${c.revision}`,
      `${c.chapters.map((ch) => `<section class="chapter-section"><h3>${e(ch.title)}</h3>${ch.lessons.map((l, i) => `<div class="detail-row"><div><strong>${i + 1}. ${e(l.title)}</strong><p>${e(l.text)}</p></div>${badge(l.required ? "Bắt buộc" : "Tùy chọn", "grey")}</div>`).join("")}</section>`).join("")}<div class="dialog-actions">${btn("Thêm bài học", "b-new-lesson", `data-id="${e(c.id)}"`, "secondary")}${btn(c.status === "published" ? "Chuyển về nháp" : "Xuất bản", "toggle-course", `data-id="${e(c.id)}"`)}</div><p class="small muted section-space">Thêm bài tạo revision mới; kết quả lớp đã ghi nhận giữ nguyên. Nội dung đã giao không tự thay đổi.</p>`,
    );
  }

  function scheduleView() {
    const visible = tenant().sessions.filter((s) =>
      canClass(classOf(s.classId)),
    );
    return (
      header(
        "Lịch & điểm danh",
        "Buổi học, chuyên cần và quyết định tính phí là các trạng thái riêng.",
      ) +
      `<div class="cards">${visible.map((s) => `<article class="panel task-card"><div class="inline">${tag(s.status)}${badge("Asia/Ho_Chi_Minh", "grey")}</div><h2>${e(classOf(s.classId)?.name)}</h2><p>${date(s.start)}</p><p>${Object.keys(s.attendance).length} học viên đã ghi nhận chuyên cần</p><p class="small">Tính phí: ${s.charge === "undecided" ? "Chưa quyết định" : s.charge === "chargeable" ? "Có tính phí" : "Miễn phí"}</p>${btn("Điểm danh & buổi học", "b-session", `data-id="${e(s.id)}"`, "secondary")}</article>`).join("") || empty("Chưa có buổi được phân công", "Lịch tạo theo các lớp bạn được phụ trách.")}</div>`
    );
  }
  function sessionDialog(sessionId) {
    const s = tenant().sessions.find((s) => s.id === sessionId),
      c = classOf(s?.classId);
    if (!s || !canClass(c)) return deny("Không có quyền xem buổi học.");
    if (c.status !== "active") {
      openDialog(
        "Buổi học đã lưu",
        e(c.name),
        notice(
          "Lớp đã kết thúc: lịch và điểm danh chỉ xem. Mở lại lớp trước khi sửa.",
        ) +
          `<p>Thời gian: ${date(s.start)}</p><p>Trạng thái: ${e(labels[s.status] || s.status)}</p><p>${e(s.reason)}</p>`,
      );
      return;
    }
    const ns = tenant().enrollments.filter(
      (n) => n.classId === c.id && n.status === "active",
    );
    openDialog(
      "Điểm danh & buổi học",
      e(c.name),
      form(
        "b-session-form",
        `<input type="hidden" name="sessionId" value="${e(s.id)}">${selectField(
          "Trạng thái buổi",
          "status",
          [
            ["scheduled", "Theo lịch"],
            ["completed", "Hoàn thành"],
            ["canceled", "Đã hủy"],
          ],
          s.status,
        )}${ns
          .map((n) =>
            selectField(
              e(memberOf(n.memberId)?.name),
              `attendance-${n.memberId}`,
              [
                ["not_recorded", "Chưa ghi nhận"],
                ["present", "Có mặt"],
                ["absent", "Vắng"],
                ["late", "Đi muộn"],
                ["excused", "Nghỉ có phép"],
              ],
              s.attendance[n.memberId] || "not_recorded",
            ),
          )
          .join("")}${selectField(
          "Quyết định tính phí (riêng với chuyên cần)",
          "charge",
          [
            ["undecided", "Chưa quyết định"],
            ["chargeable", "Có tính phí"],
            ["free", "Miễn phí"],
          ],
          s.charge,
          managers() ? "" : "disabled",
        )}<label class="field">Lý do hủy / ghi chú<textarea name="reason" maxlength="500">${e(s.reason)}</textarea></label><p class="small muted">Hủy buổi cần lý do. Chọn tính phí không tự tạo giao dịch học phí.</p>`,
      ),
    );
  }

  function subscriptions() {
    const t = tenant(),
      p = limits();
    return (
      header(
        "Gói dịch vụ & mức sử dụng",
        "Loại workspace, quyền lợi gói và trạng thái thanh toán được quản lý riêng.",
        t.type === "personal"
          ? btn("Chuyển sang Organization", "upgrade-type", "", "secondary")
          : badge("Organization"),
      ) +
      notice(
        "Giá, hạn mức và thời gian trong bản mẫu là đề xuất minh họa; thao tác không phát sinh thanh toán.",
      ) +
      `<section class="panel"><div class="panel-head"><div><h2>${e(p.name)} · ${t.type === "personal" ? "Personal" : "Organization"}</h2><p>Kỳ minh họa kết thúc ${date(t.billing.periodEnd)}</p></div>${tag(t.billing.status)}</div><div class="usage-grid">${usedBar("Học viên hoạt động", count("student"), p.students, "Một người học nhiều lớp tính một seat.")}${usedBar("Lớp đang mở", activeClasses(), p.classes, "Lớp đã kết thúc không chiếm quota lớp mở.")}${usedBar("Giáo viên", teachingSeats(), p.teachers, "Gồm owner đang giảng dạy; Personal tối đa một.")}</div><div class="scenario-controls"><strong>Thử trạng thái hợp đồng</strong>${selectField(
        "Trạng thái thanh toán demo",
        "billing-scenario",
        [
          ["active", "Active · Đang sử dụng"],
          ["trialing", "Trial · Dùng thử"],
          ["past_due", "Past due · Đang gia hạn"],
          ["restricted", "Restricted · Chỉ xem"],
          ["canceled", "Canceled · Đã hết hợp đồng"],
        ],
        t.billing.status,
        'id="billing-scenario"',
      )}</div></section>` +
      `<div class="plans section-space">${Object.entries(ctx.plans)
        .map(
          ([key, p]) =>
            `<article class="plan ${key === t.plan ? "current" : ""}"><h2>${p.name}</h2><div class="price">${money(p.price)}</div><p>/ tháng · giá mẫu</p><ul><li>${p.students} learner seats</li><li>${p.classes} lớp đang mở</li><li>${t.type === "personal" ? 1 : p.teachers} giáo viên</li><li>${p.storage} lưu trữ (chưa đo usage)</li><li>${p.branding ? "Thương hiệu riêng" : "Thương hiệu nền tảng"}</li></ul>${btn(key === t.plan ? "Đang sử dụng" : "Áp dụng gói demo", "change-plan", `data-plan="${key}" ${key === t.plan ? "disabled" : ""}`)}</article>`,
        )
        .join(
          "",
        )}</div><section class="panel section-space">${contentTitle("Lịch sử gói SaaS")}${t.billing.invoices.length ? tableWrap(`<table><thead><tr><th>Thời điểm</th><th>Gói</th><th>Giá tham chiếu</th><th>Ghi nhận</th></tr></thead><tbody>${t.billing.invoices.map((i) => `<tr><td>${date(i.at)}</td><td>${e(i.plan)}</td><td>${money(i.amount)}</td><td>Đổi gói demo · chưa thu tiền</td></tr>`).join("")}</tbody></table>`) : empty("Chưa có giao dịch", "Đổi gói không đồng nghĩa có doanh thu thực nhận.")}</section>`
    );
  }
  const paid = (invoice) =>
    invoice.payments.reduce((sum, p) => sum + p.amount, 0);
  const outstanding = (invoice) =>
    Math.max(0, invoice.amount - invoice.credit - paid(invoice));
  function tuition() {
    const rows = tenant().invoices;
    return (
      header(
        "Học phí & công nợ",
        "Sổ theo dõi minh họa của trung tâm, tách khỏi phí SaaS của LinguaCraft.",
        btn("Tạo khoản phải thu", "b-new-invoice"),
      ) +
      notice(
        "Đang minh họa khoản thu trọn khóa/kỳ bằng ghi nhận thủ công. Không xử lý thanh toán thật hoặc phát hành hóa đơn thuế.",
      ) +
      stats([
        [
          "Khoản phải thu",
          money(rows.reduce((s, i) => s + i.amount - i.credit, 0)),
          "Sau điều chỉnh",
          "credit",
        ],
        [
          "Tiền đã phân bổ",
          money(rows.reduce((s, i) => s + paid(i), 0)),
          "Thanh toán ghi nhận demo",
          "check",
        ],
        [
          "Còn phải thu",
          money(rows.reduce((s, i) => s + outstanding(i), 0)),
          "Không phải doanh thu SaaS",
          "chart",
        ],
        [
          "Học viên có khoản thu",
          new Set(rows.map((i) => i.memberId)).size,
          "Theo membership của workspace",
          "users",
        ],
      ]) +
      `<section class="panel">${rows.length ? tableWrap(`<table><thead><tr><th>Học viên / Khoản thu</th><th>Phải thu</th><th>Đã phân bổ</th><th>Còn lại</th><th>Thao tác</th></tr></thead><tbody>${rows.map((i) => `<tr><td><strong>${e(memberOf(i.memberId)?.name)}</strong><small>${e(i.label)}</small></td><td>${money(i.amount - i.credit)}</td><td>${money(paid(i))}</td><td>${money(outstanding(i))}</td><td>${btn("Chi tiết & ghi nhận", "b-invoice", `data-id="${e(i.id)}"`, "ghost")}</td></tr>`).join("")}</tbody></table>`) : empty("Chưa có khoản học phí", "Tạo khoản phải thu cho học viên đã tham gia workspace.")}</section>`
    );
  }
  function invoiceDialog(invoiceId) {
    const invoice = tenant().invoices.find((i) => i.id === invoiceId);
    if (!invoice) return;
    openDialog(
      e(memberOf(invoice.memberId)?.name),
      e(invoice.label),
      `<div class="detail-row"><span>Còn phải thu</span><strong>${money(outstanding(invoice))}</strong></div>${invoice.payments.map((p) => `<div class="detail-row"><div><strong>${money(p.amount)}</strong><p>${e(p.reference)} · ${date(p.at)}</p></div>${badge("Đã phân bổ")}</div>`).join("")}${invoice.adjustments.map((a) => `<p class="notice">Điều chỉnh giảm ${money(a.amount)} · ${e(a.reason)}</p>`).join("")}${outstanding(invoice) > 0 ? form("b-payment-form", `<input type="hidden" name="invoiceId" value="${e(invoice.id)}">${input("Số tiền nhận và phân bổ (VND)", "amount", "number", `min="1" max="${outstanding(invoice)}" step="1"`)}${input("Mã tham chiếu duy nhất", "reference", "text", 'placeholder="VD: DEMO-002"')}<p class="small muted">Chỉ ghi nhận tối đa số còn phải thu; mã trùng sẽ bị chặn.</p>`) : badge("Đã phân bổ đủ")}${btn("Điều chỉnh giảm", "b-credit", `data-id="${e(invoice.id)}"`, "secondary section-space")}`,
    );
  }

  function brandingView() {
    return (
      ctx.baseBranding() +
      `<section class="panel section-space"><div class="panel-head"><div><h2>Xuất bản website</h2><p>Chỉ khóa học đã xuất bản mới xuất hiện công khai.</p></div>${badge(tenant().sitePublished ? "Đã công khai" : "Bản nháp", tenant().sitePublished ? "" : "orange")}</div>${btn(tenant().sitePublished ? "Gỡ công khai" : "Xuất bản website demo", "b-publish-site")}</section>`
    );
  }
  function publicView() {
    if (tenant().status !== "active")
      return (
        header("Website tạm ngừng", e(tenant().name)) +
        empty("Centre chưa tiếp nhận đăng ký mới", "Vui lòng quay lại sau.")
      );
    if (!tenant().sitePublished)
      return (
        header("Website chưa công khai", e(tenant().name)) +
        `<section class="panel empty">${icon("globe")}<h2 class="section-space">Trang giới thiệu đang được chuẩn bị</h2><p>Chủ workspace có thể chỉnh thương hiệu và xuất bản trang trong cổng quản lý.</p></section>`
      );
    return `<section class="public-hero"><span class="eyebrow">${e(tenant().name)}</span><h1>Học ngôn ngữ theo cách của bạn.<br>Tự tin bước xa.</h1><p>${e(tenant().tagline)}</p>${btn("Đăng ký tư vấn demo", "consult")}</section><div class="cards">${tenant()
      .courses.filter((c) => c.status === "published")
      .map(
        (c) =>
          `<article class="panel task-card">${badge(c.level)}<h2>${e(c.name)}</h2><p>Lộ trình ${c.chapters.reduce((n, ch) => n + ch.lessons.length, 0)} bài học</p>${btn("Tư vấn khóa học", "consult", `data-id="${e(c.id)}"`, "secondary")}</article>`,
      )
      .join("")}</div>`;
  }
  function leadsView() {
    return (
      header(
        "Đăng ký tư vấn",
        "Theo dõi yêu cầu từ website; liên hệ chỉ lưu trong trình duyệt demo.",
      ) +
      `<section class="panel">${
        tenant().consultations.length
          ? tableWrap(
              `<table><thead><tr><th>Người đăng ký</th><th>Nội dung</th><th>Trạng thái</th><th>Xử lý</th></tr></thead><tbody>${tenant()
                .consultations.map(
                  (l) =>
                    `<tr><td><strong>${e(l.name)}</strong><small>${e(l.email)}</small></td><td>${e(l.note || l.message || "Tư vấn khóa học")}</td><td>${badge(l.leadStatus === "contacted" ? "Đã liên hệ" : "Mới", l.leadStatus === "contacted" ? "" : "orange")}</td><td>${btn(l.leadStatus === "contacted" ? "Đánh dấu mới" : "Đã liên hệ demo", "b-lead", `data-id="${e(l.id)}"`, "ghost")}</td></tr>`,
                )
                .join("")}</tbody></table>`,
            )
          : empty(
              "Chưa có đăng ký tư vấn",
              "Xuất bản website rồi gửi một yêu cầu demo để thử quy trình.",
            )
      }</section>`
    );
  }
  function aiView() {
    const usage = tenant().ai,
      reserved = usage.jobs.filter((j) => j.status === "queued").length;
    return (
      header(
        "AI & hạn mức",
        "AI sinh bản nháp; giáo viên duyệt trước khi dùng trong lớp.",
        btn("Tạo tác vụ mẫu", "b-new-ai"),
      ) +
      notice(
        "Mô phỏng quy trình xử lý và quota, không gọi mô hình AI. Một tác vụ mẫu = một đơn vị minh họa.",
      ) +
      `<section class="panel">${usedBar("Đơn vị AI trong kỳ mẫu", usage.consumed + reserved, usage.limit, `${usage.consumed} đã dùng · ${reserved} đang giữ chỗ. Lỗi xử lý giải phóng chỗ.`)}</section><section class="panel section-space">${contentTitle("Hàng chờ tác vụ")}${usage.jobs.length ? usage.jobs.map((j) => `<div class="assignment-row"><div><h3>${e(j.title)}</h3><p>${e(j.actor)} · ${date(j.at)}</p>${badge({ queued: "Đang chờ", succeeded: "Xong · cần giáo viên duyệt", failed: "Lỗi · đã hoàn quota" }[j.status], j.status === "queued" ? "orange" : "grey")}${j.status === "succeeded" ? "<p>Bản nháp mẫu: “你好” có nghĩa là gì? Đáp án: Xin chào.</p>" : ""}</div>${j.status === "queued" ? btn("Hoàn tất demo", "b-ai-success", `data-id="${e(j.id)}"`, "secondary") + btn("Mô phỏng lỗi", "b-ai-fail", `data-id="${e(j.id)}"`, "ghost") : ""}</div>`).join("") : empty("Chưa có tác vụ", "Tạo một tác vụ để thử giữ chỗ, hoàn tất và hoàn quota.")}</section>`
    );
  }
  function auditView() {
    return (
      header(
        "Nhật ký hoạt động",
        "Lịch sử thao tác của workspace đang chọn; dữ liệu demo trên thiết bị này.",
      ) +
      `<section class="panel">${tenant()
        .logs.map(
          (l) =>
            `<div class="detail-row"><div><strong>${e(l.text)}</strong><p>${e(l.actor || "Khởi tạo / hoạt động demo trước đây")}</p></div><span>${e(l.time)}</span></div>`,
        )
        .join("")}</section>`
    );
  }

  function studentView(studentPage, fallback) {
    selfLearning.completed = selfState().completed;
    if (ctx.scope().selfStudy)
      return (
        header(
          "Tự học độc lập",
          "Tiến độ cá nhân tách khỏi lớp và hợp đồng của workspace.",
          btn("Về lớp của tôi", "self-study", "", "secondary"),
        ) +
        `<section class="panel learning-card"><div class="flashcard">学习</div><h2>Giữ nhịp học mỗi ngày</h2><p>${selfLearning.completed.length} hoạt động mẫu hoàn tất trong hồ sơ tự học.</p>${btn("Ôn flashcard", "flashcard", "", "section-space")}${btn("Hoàn tất một hoạt động tự học", "b-self-complete", "", "secondary section-space")}</section>`
      );
    const m = actor();
    if (m?.role !== "student")
      return empty(
        "Chọn tài khoản học viên",
        "Dùng bộ chọn tài khoản demo ở phía trên để xem cổng học theo enrollment.",
      );
    const ns = tenant().enrollments.filter((n) => n.memberId === m.id),
      current = ns.filter((n) => n.status === "active");
    if (studentPage === "assignments") {
      const rows = tenant().submissions.filter((s) => s.memberId === m.id);
      return (
        header(
          "Bài tập của tôi",
          "Lần nộp, hạn nộp và phản hồi được giữ theo lớp.",
        ) +
        `<section class="panel">${
          rows
            .map((s) => {
              const t = tenant().tasks.find((t) => t.id === s.taskId);
              return `<article class="assignment-row"><div><h2>${e(t.title)}</h2><p>${e(classOf(t.classId)?.name)} · Hạn ${date(t.deadline)} · Lần ${s.attempt}/${t.maxAttempts}</p><div class="inline">${tag(s.status)}${s.grade !== null ? badge(`${s.grade}/10`) : ""}</div>${s.feedback ? `<p class="feedback-note">${e(s.feedback)}</p>` : ""}</div>${["draft", "returned"].includes(s.status) && enrolled(t.classId, m.id) && classOf(t.classId)?.status === "active" ? btn("Làm & nộp bài", "b-student-submit", `data-id="${e(s.id)}"`) : ""}</article>`;
            })
            .join("") ||
          empty(
            "Chưa có bài được giao",
            "Thành viên workspace chỉ thấy bài thuộc lớp đã ghi danh.",
          )
        }</section>`
      );
    }
    if (studentPage === "schedule")
      return (
        header("Lịch học của tôi", "Chỉ các lớp đã ghi danh.") +
        `<section class="panel">${
          current
            .map((n) => {
              const c = classOf(n.classId);
              return `<div class="detail-row"><div><h2>${e(c.name)}</h2><p>${e(c.schedule)} · ${e(c.room)}</p></div><strong>${e(c.time)}</strong></div>`;
            })
            .join("") || empty("Chưa có lịch", "Bạn chưa ghi danh vào lớp nào.")
        }</section>`
      );
    if (studentPage !== "overview") return fallback();
    const xp = tenant()
      .learningEvents.filter((event) => event.memberId === m.id)
      .reduce((n, event) => n + event.xp, 0);
    return (
      header(
        `Chào ${e(m.name.split(" ").slice(-1)[0])}, hôm nay mình học gì?`,
        `${e(tenant().name)} · Các lớp bạn đã ghi danh`,
        btn("Chuyển sang tự học", "self-study", "", "secondary"),
      ) +
      stats([
        [
          "Lớp đang học",
          current.filter((n) => classOf(n.classId)?.status === "active").length,
          "Theo enrollment",
          "class",
        ],
        [
          "Bài cần nộp",
          tenant().submissions.filter(
            (s) =>
              s.memberId === m.id && ["draft", "returned"].includes(s.status),
          ).length,
          "Bản nháp / làm lại",
          "book",
        ],
        ["XP trong workspace", xp, "Cấp một lần từ bài đạt yêu cầu", "chart"],
        [
          "Bài đã phản hồi",
          tenant().submissions.filter(
            (s) => s.memberId === m.id && s.status === "graded",
          ).length,
          "Kết quả theo từng lớp",
          "check",
        ],
      ]) +
      `<section class="panel">${contentTitle("Lớp & tiến độ của tôi")}${
        ns
          .map((n) => {
            const c = classOf(n.classId),
              course = courseOf(c?.courseId);
            return `<article class="assignment-row"><div><h2>${e(c?.name)}</h2><p>${e(course?.name)} · ${n.progress || 0}% hoàn thành</p>${tag(n.status)} ${c?.status === "closed" ? badge("Lớp đã kết thúc", "grey") : ""}</div>${n.status === "active" && c?.status === "active" && course?.status === "published" ? btn("Tiếp tục học", "learn", `data-id="${e(course.id)}"`, "secondary") : badge("Giữ lịch sử kết quả", "grey")}</article>`;
          })
          .join("") ||
        empty(
          "Bạn chưa ghi danh lớp nào",
          "Liên hệ giáo viên để được ghi danh; bạn vẫn có thể tự học độc lập.",
        )
      }</section>`
    );
  }

  function platformLog(t, message) {
    t.platformEvents ||= [];
    t.platformEvents.unshift({
      id: id(),
      text: message,
      actor: "Bạn · Platform Owner",
      at: now(),
    });
    t.platformEvents = t.platformEvents.slice(0, 100);
  }
  function platformCommit(t, message) {
    prepare();
    platformLog(t, message);
    ctx.persist();
    if ($("#dialog").open) closeDialog();
    ctx.render();
    toast("Đã cập nhật centre trong bản mẫu quản trị nền tảng.");
  }
  function centreTable(items) {
    if (!items.length)
      return empty(
        "Không có centre phù hợp",
        "Thử tên, loại centre hoặc trạng thái khác.",
      );
    return tableWrap(
      `<table><thead><tr><th>Centre / Chủ sở hữu</th><th>Loại</th><th>Gói</th><th>Vận hành / Hợp đồng</th><th>Sử dụng</th><th>Quản lý</th></tr></thead><tbody>${items
        .map((t) => {
          const owner = t.members.find((m) => m.role === "owner");
          return `<tr><td><strong>${e(t.name)}</strong><small>${e(owner?.name || "Chưa có owner")} · ${e(owner?.email || "")}</small><small>${e(t.slug)}</small></td><td>${badge(centreTypeName(t), t.type === "organization" ? "" : "grey")}</td><td>${e(ctx.plans[t.plan].name)}</td><td><div class="inline">${tag(t.status)}${tag(t.billing.status)}</div></td><td>${t.members.filter((m) => m.role === "student" && m.status === "active").length} learner seats<small>${t.classes.filter((c) => c.status === "active").length} lớp mở</small></td><td>${btn("Quản lý centre", "b-platform-detail", `data-id="${e(t.id)}"`, "secondary")}</td></tr>`;
        })
        .join("")}</tbody></table>`,
    );
  }
  function platformView() {
    const all = ctx.getTenants(),
      orgs = all.filter((t) => t.type === "organization"),
      personal = all.filter((t) => t.type === "personal");
    const add = btn(`${icon("plus")} Tạo centre`, "b-platform-create");
    if (platformPage === "audit") {
      const events = all
        .flatMap((t) =>
          (t.platformEvents || []).map((event) => ({
            ...event,
            centre: t.name,
          })),
        )
        .sort((a, b) => b.at.localeCompare(a.at));
      return (
        header(
          "Nhật ký nền tảng",
          "Thao tác của bạn trên Organization và Personal Centre.",
        ) +
        `<section class="panel">${events.length ? events.map((event) => `<div class="detail-row"><div><strong>${e(event.text)}</strong><p>${e(event.centre)} · ${e(event.actor)}</p></div><span>${date(event.at)}</span></div>`).join("") : empty("Chưa có thao tác quản trị", "Tạo centre hoặc cập nhật hợp đồng để xem lịch sử.")}</section>`
      );
    }
    if (platformPage === "plans")
      return (
        header(
          "Gói & hợp đồng các centre",
          "Phí SaaS của nền tảng được quản lý riêng với học phí của từng centre.",
          add,
        ) +
        notice(
          "Giá gói là minh họa. Giá trị gói tham chiếu không phải tiền đã thu hoặc doanh thu thực nhận.",
        ) +
        `<section class="panel">${centreTable(all)}</section>`
      );
    if (platformPage === "centres") {
      const filtered = all.filter(
        (t) =>
          `${t.name} ${t.slug} ${t.members.find((m) => m.role === "owner")?.email || ""}`
            .toLowerCase()
            .includes(centreQuery.toLowerCase()) &&
          (centreType === "all" || t.type === centreType) &&
          (centreStatus === "all" || t.status === centreStatus),
      );
      return (
        header(
          "Organization & Personal Centre",
          "Một nơi để bạn quản lý toàn bộ khách hàng của LinguaCraft.",
          add,
        ) +
        `<section class="panel centre-filters"><label class="field">Tìm centre hoặc email chủ sở hữu<input type="search" id="centre-search" value="${e(centreQuery)}" placeholder="Tên centre, slug, email…"></label>${selectField(
          "Loại centre",
          "centre-type",
          [
            ["all", "Tất cả"],
            ["organization", "Organization"],
            ["personal", "Personal Centre"],
          ],
          centreType,
          'id="centre-type"',
        )}${selectField(
          "Trạng thái vận hành",
          "centre-status",
          [
            ["all", "Tất cả"],
            ["active", "Đang hoạt động"],
            ["suspended", "Tạm khóa"],
            ["archived", "Lưu trữ"],
          ],
          centreStatus,
          'id="centre-status"',
        )}</section><section class="panel section-space"><div class="panel-head"><h2>${filtered.length} centre</h2>${badge("Phạm vi toàn nền tảng", "grey")}</div>${centreTable(filtered)}</section>`
      );
    }
    return (
      header(
        "Chào bạn, quản trị LinguaCraft",
        "Cổng riêng của chủ nền tảng · Quản lý Organization và Personal Centre.",
        add,
      ) +
      `<section class="teaching-summary"><div><span class="eyebrow">PLATFORM ADMIN</span><h2>Nắm toàn bộ centre. Quản lý đúng cấp nền tảng.</h2><p>Tạo centre, quản lý owner, gói, trạng thái và hạn mức. Hoạt động dạy học nằm trong cổng quản trị từng centre.</p></div>${btn("Xem tất cả centre", "b-platform-nav", 'data-key="centres"', "secondary")}</section>` +
      stats([
        [
          "Tổng centre",
          all.length,
          `${all.filter((t) => t.status === "active").length} đang hoạt động`,
          "branch",
        ],
        ["Organization", orgs.length, "Trung tâm nhiều giáo viên", "users"],
        [
          "Personal Centre",
          personal.length,
          "Giáo viên kinh doanh độc lập",
          "class",
        ],
        [
          "Cần theo dõi",
          all.filter(
            (t) =>
              t.status !== "active" ||
              ["past_due", "restricted", "canceled"].includes(t.billing.status),
          ).length,
          "Vận hành / hợp đồng",
          "shield",
        ],
      ]) +
      `<section class="panel"><div class="panel-head"><div><h2>Danh sách centre</h2><p>Cả hai loại centre thuộc phạm vi quản lý của bạn.</p></div>${btn("Bộ lọc & quản lý", "b-platform-nav", 'data-key="centres"', "ghost")}</div>${centreTable(all)}</section><div class="notice section-space">Đang xem bằng quyền Platform Owner minh họa. Bản thật cần đăng nhập và quyền nền tảng riêng; vai trò Owner của một centre không tự cấp quyền quản trị toàn hệ thống.</div>`
    );
  }
  function platformDetail(centreId) {
    const t = ctx.getTenants().find((t) => t.id === centreId);
    if (!t) return;
    const p = ctx.plans[t.plan],
      owner = t.members.find((m) => m.role === "owner");
    openDialog(
      e(t.name),
      `${centreTypeName(t)} · ${e(t.slug)}`,
      `<div class="inline">${tag(t.status)}${tag(t.billing.status)}</div><section class="section-space"><h3>Chủ centre</h3><p>${e(owner?.name)} · ${e(owner?.email)}</p></section><div class="usage-grid section-space">${usedBar("Học viên hoạt động", t.members.filter((m) => m.role === "student" && m.status === "active").length, p.students, "Một identity tính một learner seat.")}${usedBar("Lớp đang mở", t.classes.filter((c) => c.status === "active").length, p.classes, "Lịch sử lớp được giữ khi đổi gói.")}</div><section class="section-space"><h3>Cập nhật cấp nền tảng</h3>${form(
        "b-platform-update-form",
        `<input type="hidden" name="centreId" value="${e(t.id)}">${input("Tên centre", "name", "text", `value="${e(t.name)}"`)}${selectField(
          "Gói SaaS",
          "plan",
          Object.entries(ctx.plans).map(([key, p]) => [
            key,
            `${p.name} · ${money(p.price)}/tháng demo`,
          ]),
          t.plan,
        )}${selectField(
          "Vận hành centre",
          "status",
          [
            ["active", "Đang hoạt động"],
            ["suspended", "Tạm khóa"],
            ["archived", "Lưu trữ, giữ dữ liệu"],
          ],
          t.status,
        )}${selectField(
          "Trạng thái hợp đồng",
          "billingStatus",
          [
            ["active", "Active"],
            ["trialing", "Trial"],
            ["past_due", "Past due / gia hạn"],
            ["restricted", "Chỉ xem"],
            ["canceled", "Đã hết hợp đồng"],
          ],
          t.billing.status,
        )}${input("Lý do cập nhật / ghi chú quản trị", "reason")}`,
      )}</section>${t.type === "personal" ? btn("Nâng lên Organization", "b-platform-upgrade", `data-id="${e(t.id)}"`, "secondary") : ""}<p class="small muted section-space">Tạm khóa/lưu trữ giữ dữ liệu và hạn chế thao tác của centre. Đổi gói không tự thu tiền hoặc xóa dữ liệu vượt quota.</p>`,
    );
  }
  function decoratePlatform() {
    $(".brand small").textContent = "QUẢN TRỊ NỀN TẢNG";
    $(".workspace").innerHTML =
      `<div class="platform-owner-label">${icon("shield")}<strong>Platform Owner</strong></div><p class="small">Bạn · Quản trị LinguaCraft</p><div class="workspace-type">Phạm vi: Tất cả centre</div>`;
    $(".nav-label").textContent = "CỔNG ADMIN CỦA BẠN";
    $(".nav").innerHTML = platformNav
      .map(
        ([key, title, symbol]) =>
          `<button data-action="b-platform-nav" data-key="${key}" class="${platformPage === key ? "active" : ""}" ${platformPage === key ? 'aria-current="page"' : ""}>${icon(symbol)}${title}</button>`,
      )
      .join("");
    $(".sidebar-bottom").innerHTML =
      `${btn("Tạo Organization / Personal", "b-platform-create", "", "workspace-create")}<div class="user"><span class="avatar">AD</span><div>Bạn<small>Chủ nền tảng LinguaCraft · Demo</small></div></div>`;
    $(".top-actions>.avatar").textContent = "AD";
    $(".top-actions>.avatar").setAttribute("aria-label", "Platform Owner demo");
    $(".breadcrumb").textContent =
      `Platform Admin / ${platformNav.find((n) => n[0] === platformPage)?.[1]}`;
    $(".topbar").insertAdjacentHTML(
      "afterend",
      '<section class="business-context platform-context"><div><span class="eyebrow">KHÔNG GIAN QUẢN TRỊ RIÊNG CỦA BẠN</span><p>Tất cả Organization & Personal Centre</p></div><span class="tag">Platform Owner · Bản xem trước</span></section>',
    );
  }

  function decorate() {
    const { portal, page } = ctx.scope(),
      t = tenant(),
      m = actor();
    if (portal === "platform") {
      decoratePlatform();
      return;
    }
    const roleOptions = t.members
      .filter((m) => m.status === "active")
      .map((m) => [m.id, `${m.name} · ${roleNames[m.role]}`]);
    $(".topbar").insertAdjacentHTML(
      "afterend",
      `<section class="business-context" aria-label="Ngữ cảnh bản xem trước"><div><span class="eyebrow">BẢN XEM TRƯỚC NGHIỆP VỤ</span><p>${e(t.name)} <span>·</span> ${e(roleNames[m?.role] || "Không có quyền")} ${portal === "platform" ? "· Chế độ vận hành nền tảng demo" : ""}</p></div>${selectField("Xem bằng tài khoản demo", "viewer", roleOptions, t.viewerId, 'id="business-viewer"')}</section>`,
    );
    const isRestricted = t.billing.mode === "read_only";
    if (
      portal !== "public" &&
      portal !== "platform" &&
      (isRestricted || t.billing.status === "past_due")
    )
      $("#content").insertAdjacentHTML(
        "afterbegin",
        `<div class="notice warning">${isRestricted ? "Hợp đồng đang ở chế độ chỉ xem. Dữ liệu và kết quả được giữ; Owner có thể xử lý trong Gói dịch vụ." : "Hợp đồng chậm thanh toán · Trong thời gian gia hạn mẫu, các tác vụ vẫn hoạt động."}</div>`,
      );
    if (portal === "tenant") {
      document.querySelectorAll(".nav [data-page]").forEach((node) => {
        if (!allowedPages().includes(node.dataset.page)) node.remove();
      });
      if (!allowedPages().includes(page))
        $("#content").innerHTML =
          header(
            "Bạn không có quyền xem mục này",
            "Chuyển vai trò demo hoặc chọn mục được cấp trong menu.",
          ) +
          empty(
            "Phạm vi theo vai trò",
            "Teacher chỉ thấy lớp được phân công. Quản lý gói chỉ dành cho Owner.",
          );
      if (role() !== "owner") $(".workspace-create").hidden = true;
    }
    $(".user").innerHTML =
      `<span class="avatar">${e(m?.name.split(" ").slice(-1)[0][0] || "?")}</span><div>${e(m?.name || "Không có quyền")}<small>${e(roleNames[m?.role] || "Membership không hoạt động")} · Demo</small></div>`;
    $(".workspace-type").textContent =
      `${t.type === "personal" ? "Personal" : "Organization"} · ${limits().name} · ${roleNames[m?.role] || "Không có quyền"}`;
  }

  function openTaskForm() {
    if (!requireRole(teacher())) return;
    if (!classOptions().length)
      return deny("Tạo hoặc nhận phân công lớp đang mở trước khi giao bài.");
    openDialog(
      "Giao bài tập",
      "Bài được giao cho các học viên đang ghi danh trong lớp.",
      form(
        "b-task-form",
        input("Tên bài tập", "name") +
          selectField("Lớp nhận bài", "classId", classOptions()) +
          input(
            "Hạn nộp",
            "deadline",
            "datetime-local",
            `value="${future(3).slice(0, 16)}"`,
          ) +
          input(
            "Số lần nộp tối đa",
            "maxAttempts",
            "number",
            'min="1" max="5" value="2"',
          ) +
          '<label class="checkline"><input name="allowLate" type="checkbox" checked> Cho phép nộp muộn</label>',
      ),
    );
  }
  function handleAction(action, target) {
    const key = target.dataset.id,
      t = tenant();
    if (action.startsWith("b-platform-")) {
      if (!platformMode()) {
        deny(
          "Quản lý toàn bộ centre chỉ có trong cổng Platform Admin của bạn.",
        );
        return true;
      }
      if (action === "b-platform-nav") {
        platformPage = target.dataset.key;
        ctx.render();
        $("#content").focus({ preventScroll: true });
        window.scrollTo(0, 0);
        return true;
      }
      if (action === "b-platform-detail") {
        platformDetail(key);
        return true;
      }
      if (action === "b-platform-create") {
        openDialog(
          "Tạo centre trên LinguaCraft",
          "Bạn khởi tạo centre và tài khoản owner minh họa. Chưa gửi thông tin đăng nhập thật.",
          form(
            "b-platform-create-form",
            input("Tên centre", "name") +
              selectField("Loại centre", "type", [
                ["organization", "Organization · Trung tâm"],
                ["personal", "Personal Centre · Giáo viên độc lập"],
              ]) +
              input(
                "Định danh centre",
                "slug",
                "text",
                'pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="VD: tieng-trung-hoa-mai"',
              ) +
              input("Họ tên chủ centre", "ownerName") +
              input("Email chủ centre (demo)", "ownerEmail", "email") +
              selectField(
                "Gói ban đầu",
                "plan",
                Object.entries(ctx.plans).map(([key, p]) => [
                  key,
                  `${p.name} · ${money(p.price)}/tháng demo`,
                ]),
                "starter",
              ),
          ),
        );
        return true;
      }
      if (action === "b-platform-upgrade") {
        const centre = ctx.getTenants().find((t) => t.id === key);
        if (!centre || centre.type !== "personal") return true;
        closeDialog();
        openDialog(
          "Nâng Personal Centre thành Organization",
          e(centre.name),
          notice(
            "Giữ nguyên ID, owner, lớp, bài và lịch sử. Gói hợp đồng giữ nguyên; giới hạn nhân sự tiếp tục theo gói.",
          ) +
            `<div class="dialog-actions">${btn("Hủy", "close", "", "secondary")}${btn("Xác nhận nâng loại centre", "b-platform-confirm-upgrade", `data-id="${e(centre.id)}"`)}</div>`,
        );
        return true;
      }
      if (action === "b-platform-confirm-upgrade") {
        const centre = ctx.getTenants().find((t) => t.id === key);
        if (!centre || centre.type !== "personal") return true;
        centre.type = "organization";
        platformCommit(
          centre,
          "Platform Owner nâng Personal Centre thành Organization; giữ gói và dữ liệu",
        );
        return true;
      }
      return true;
    }
    if (action === "b-member-tab") {
      memberTab = target.dataset.key;
      ctx.render();
      return true;
    }
    if (action === "b-course-tab") {
      courseTab = target.dataset.key;
      ctx.render();
      return true;
    }
    if (action === "class-detail") {
      classDetail(key);
      return true;
    }
    if (action === "course-detail") {
      courseDialog(key);
      return true;
    }
    if (action === "grade") {
      gradeDialog(key);
      $("#b-grade-form")?.insertAdjacentHTML(
        "afterbegin",
        notice(
          "Quy tắc demo: điểm cuối từ 5/10 nhận 50 XP một lần. Đây là giả định để thử luồng, chưa là chính sách đã chốt.",
        ),
      );
      return true;
    }
    if (action === "b-new-task") {
      openTaskForm();
      return true;
    }
    if (action === "new-class") {
      if (!requireRole(managers())) return true;
      if (activeClasses() >= limits().classes)
        return !deny("Đã hết quota lớp đang mở. Kết thúc lớp cũ hoặc đổi gói.");
      if (!t.courses.length)
        return !deny("Tạo hoặc dùng mẫu một khóa học trước khi tạo lớp.");
      openDialog(
        "Tạo lớp học",
        "Lớp mới chưa có học viên. Ghi danh sau khi tạo.",
        form(
          "b-class-form",
          input("Tên lớp", "name") +
            selectField(
              "Khóa học",
              "courseId",
              t.courses.map((c) => [c.id, c.name]),
            ) +
            selectField("Giáo viên phụ trách", "teacherId", teacherOptions()) +
            input("Giờ bắt đầu", "time", "time", 'value="18:00"') +
            input("Lịch học", "schedule", "text", 'value="Thứ 2, 4, 6"') +
            input("Phòng / hình thức", "room", "text", 'value="Trực tuyến"'),
        ),
      );
      return true;
    }
    if (action === "b-enroll" || action === "b-assign-teacher") {
      if (!requireRole(managers())) return true;
      const c = classOf(key);
      if (!c || c.status !== "active")
        return !deny(
          "Lớp đã kết thúc; không thể thay đổi ghi danh hoặc phân công.",
        );
      const options =
        action === "b-enroll"
          ? t.members
              .filter(
                (m) =>
                  m.role === "student" &&
                  m.status === "active" &&
                  !enrolled(c.id, m.id),
              )
              .map((m) => [m.id, m.name])
          : teacherOptions();
      if (!options.length)
        return !deny(
          "Chưa có học viên hoạt động chưa ghi danh. Mời hoặc kích hoạt thành viên trước.",
        );
      closeDialog();
      openDialog(
        action === "b-enroll" ? "Ghi danh học viên" : "Phân công giáo viên",
        e(c.name),
        form(
          action === "b-enroll" ? "b-enroll-form" : "b-teacher-form",
          `<input type="hidden" name="classId" value="${e(c.id)}">${selectField(action === "b-enroll" ? "Học viên" : "Giáo viên", "memberId", options, c.teacherId)}`,
        ),
      );
      return true;
    }
    if (action === "b-withdraw") {
      if (!requireRole(managers())) return true;
      const n = t.enrollments.find((n) => n.id === key);
      if (!n || classOf(n.classId)?.status !== "active")
        return !deny("Lớp đã kết thúc.");
      n.status = "withdrawn";
      commit(
        `Rút học viên ${memberOf(n.memberId)?.name} khỏi ${classOf(n.classId)?.name}`,
        "Đã rút khỏi lớp; bài nộp và điểm vẫn còn.",
      );
      return true;
    }
    if (
      [
        "b-accept-invite",
        "b-expire-invite",
        "b-revoke-invite",
        "b-resend-invite",
        "b-member-status",
      ].includes(action)
    ) {
      if (!requireRole(managers())) return true;
      const m = memberOf(key);
      if (!m || m.role === "owner")
        return !deny("Owner cuối cùng không thể bị gỡ bằng thao tác này.");
      if (action === "b-accept-invite") {
        if (m.status !== "invited" || Date.parse(m.expiresAt) <= Date.now())
          return !deny(
            "Lời mời không còn hiệu lực. Gửi lại lời mời để tiếp tục.",
          );
        if (!checkSeat(m.role)) return true;
        m.status = "active";
      } else if (action === "b-member-status") {
        if (m.status !== "active" && !checkSeat(m.role)) return true;
        m.status = m.status === "active" ? "suspended" : "active";
      } else if (action === "b-resend-invite") {
        m.status = "invited";
        m.expiresAt = future(7);
      } else m.status = action === "b-expire-invite" ? "expired" : "revoked";
      commit(
        `Thành viên ${m.name}: ${labels[m.status] || m.status}`,
        m.status === "active"
          ? "Thành viên đã hoạt động; ghi danh lớp là bước tiếp theo."
          : "Đã cập nhật trạng thái lời mời/thành viên.",
      );
      return true;
    }
    if (action === "b-use-catalog") {
      if (!requireRole(teacher())) return true;
      const c = catalog.find((c) => c.id === key);
      if (!c) return true;
      t.courses.push({
        id: id(),
        name: `${c.name} · Bản riêng`,
        level: c.level,
        status: "draft",
        source: "private",
        origin: c.id,
        revision: c.revision,
        lessons: 1,
      });
      courseTab = "private";
      commit(`Tạo bản riêng từ ${c.name}`);
      return true;
    }
    if (action === "b-new-lesson") {
      if (!requireRole(teacher())) return true;
      const c = courseOf(key);
      if (!c) return true;
      closeDialog();
      openDialog(
        "Thêm bài học",
        "Tạo revision mới; không tính lại tiến độ hoặc sửa bài đã giao.",
        form(
          "b-lesson-form",
          `<input type="hidden" name="courseId" value="${e(c.id)}">${input("Tên bài học", "name")}<label class="field">Nội dung mẫu<textarea name="text" required maxlength="2000"></textarea></label><label class="checkline"><input type="checkbox" name="required" checked> Bài bắt buộc</label>`,
        ),
      );
      return true;
    }
    if (action === "b-session") {
      sessionDialog(key);
      return true;
    }
    if (action === "change-plan") {
      if (
        !requireRole(role() === "owner", "Chỉ Owner được đổi gói SaaS.", {
          billing: true,
        })
      )
        return true;
      const p = ctx.plans[target.dataset.plan];
      if (!p) return true;
      openDialog(
        `Áp dụng gói ${p.name}`,
        "Đổi gói tức thời trong bản mẫu, không thu tiền.",
        `${notice("Dữ liệu cũ được giữ. Nếu usage vượt quota gói mới, thao tác tạo mới tương ứng sẽ bị chặn; không tự xóa học viên hoặc lớp.")}<p>${money(p.price)}/tháng · ${p.students} học viên · ${p.classes} lớp đang mở.</p><div class="dialog-actions">${btn("Hủy", "close", "", "secondary")}${btn("Xác nhận gói demo", "confirm-plan", `data-plan="${target.dataset.plan}"`)}</div>`,
      );
      return true;
    }
    if (action === "confirm-plan") {
      if (
        !requireRole(role() === "owner", "Chỉ Owner được đổi gói.", {
          billing: true,
        })
      )
        return true;
      const p = ctx.plans[target.dataset.plan];
      if (!p) return true;
      t.plan = target.dataset.plan;
      t.ai.limit = t.plan === "free" ? 5 : 30;
      t.billing.invoices.unshift({
        id: id(),
        plan: p.name,
        amount: p.price,
        at: now(),
      });
      commit(
        `Đổi gói demo: ${p.name}`,
        "Đã đổi gói; dữ liệu cũ được giữ. Chưa ghi nhận thanh toán.",
      );
      return true;
    }
    if (action === "toggle-class") {
      if (!requireRole(managers())) return true;
      const c = classOf(key);
      if (!c) return true;
      if (c.status !== "active" && activeClasses() >= limits().classes)
        return !deny("Không thể mở lại: quota lớp đang mở đã đầy.");
      c.status = c.status === "active" ? "closed" : "active";
      commit(
        `Lớp ${c.name}: ${labels[c.status]}`,
        "Đã cập nhật lớp; ghi danh, bài nộp và điểm được giữ.",
      );
      return true;
    }
    if (["b-new-invoice", "b-invoice", "b-credit"].includes(action)) {
      if (!requireRole(managers() || role() === "accountant")) return true;
      if (action === "b-invoice") {
        invoiceDialog(key);
        return true;
      }
      const fields =
        action === "b-new-invoice"
          ? selectField(
              "Học viên",
              "memberId",
              t.members
                .filter((m) => m.role === "student" && m.status === "active")
                .map((m) => [m.id, m.name]),
            ) +
            input("Tên khoản thu", "name") +
            input("Số tiền (VND)", "amount", "number", 'min="1" step="1"')
          : `<input type="hidden" name="invoiceId" value="${e(key)}">${input("Số tiền điều chỉnh giảm", "amount", "number", 'min="1" step="1"')}${input("Lý do điều chỉnh", "reason")}`;
      if ($("#dialog").open) closeDialog();
      openDialog(
        action === "b-new-invoice"
          ? "Tạo khoản phải thu"
          : "Điều chỉnh giảm học phí",
        "Theo dõi nội bộ minh họa, không phát hành hóa đơn thuế.",
        form(
          action === "b-new-invoice" ? "b-invoice-form" : "b-credit-form",
          fields,
        ),
      );
      return true;
    }
    if (action === "b-publish-site") {
      if (!requireRole(managers())) return true;
      if (!limits().branding)
        return !deny(
          "Gói này chưa có thương hiệu riêng. Owner có thể đổi gói.",
        );
      t.sitePublished = !t.sitePublished;
      commit(
        t.sitePublished ? "Xuất bản website demo" : "Gỡ công khai website demo",
      );
      return true;
    }
    if (action === "b-lead") {
      if (!requireRole(managers())) return true;
      const lead = t.consultations.find((l) => l.id === key);
      if (!lead) return true;
      lead.leadStatus = lead.leadStatus === "contacted" ? "new" : "contacted";
      commit(`Cập nhật yêu cầu tư vấn: ${lead.name}`);
      return true;
    }
    if (action === "b-new-ai") {
      if (!requireRole(teacher())) return true;
      if (
        t.ai.consumed + t.ai.jobs.filter((j) => j.status === "queued").length >=
        t.ai.limit
      )
        return !deny(
          "Đã hết quota AI kỳ mẫu. Hoàn tất/hủy tác vụ chờ không tự tạo thêm quota đã dùng.",
        );
      t.ai.jobs.unshift({
        id: id(),
        title: "Sinh câu hỏi HSK · Bản nháp mẫu",
        actor: actor().name,
        actorId: actor().id,
        at: now(),
        status: "queued",
      });
      commit("Giữ chỗ 1 đơn vị AI cho tác vụ mẫu");
      return true;
    }
    if (["b-ai-success", "b-ai-fail"].includes(action)) {
      if (!requireRole(teacher())) return true;
      const j = t.ai.jobs.find((j) => j.id === key);
      if (!j || j.status !== "queued") return true;
      j.status = action === "b-ai-success" ? "succeeded" : "failed";
      if (j.status === "succeeded") t.ai.consumed++;
      commit(
        `Tác vụ AI ${j.status === "succeeded" ? "xong, cần duyệt" : "lỗi, giải phóng quota"}`,
      );
      return true;
    }
    if (action === "b-self-complete") {
      selfState().completed.push(now());
      try {
        localStorage.setItem(
          "linguacraft.self-learning.v1",
          JSON.stringify(selfLearning),
        );
      } catch {
        /* session memory retained */
      }
      ctx.render();
      toast("Đã lưu hoạt động tự học. XP của các lớp không thay đổi.");
      return true;
    }
    if (action === "b-student-submit") {
      const s = t.submissions.find((s) => s.id === key),
        task = t.tasks.find((task) => task.id === s?.taskId);
      if (!studentMaySubmit(s, task)) return true;
      openDialog(
        e(task.title),
        `Lần ${s.attempt}/${task.maxAttempts} · Hạn ${date(task.deadline)}`,
        form(
          "b-submit-form",
          `<input type="hidden" name="submissionId" value="${e(s.id)}"><label class="field">Bài làm<textarea name="text" maxlength="4000" required>${e(s.text)}</textarea></label>`,
        ),
      );
      return true;
    }
    if (action === "learn") {
      const n = t.enrollments.find(
          (n) =>
            n.memberId === actor()?.id &&
            n.status === "active" &&
            classOf(n.classId)?.status === "active" &&
            classOf(n.classId)?.courseId === key,
        ),
        c = courseOf(key);
      if (!n || !c || c.status !== "published" || !canWrite())
        return !deny(
          "Nội dung chỉ mở khi bạn có ghi danh hoạt động và lớp đang mở.",
        );
      currentLesson = n.id;
      const lesson = c.chapters[0]?.lessons[0];
      openDialog(
        e(lesson?.title || c.name),
        `${e(c.name)} · Revision ${c.revision}`,
        `<div class="learning-card"><div class="flashcard">你好</div><p>${e(lesson?.text || "Nǐ hǎo · Xin chào")}</p></div><div class="dialog-actions">${btn("Hoàn thành bài mẫu", "complete-lesson")}</div>`,
      );
      return true;
    }
    if (action === "complete-lesson") {
      const n = t.enrollments.find((n) => n.id === currentLesson);
      if (
        !n ||
        n.memberId !== actor()?.id ||
        n.status !== "active" ||
        classOf(n.classId)?.status !== "active" ||
        !canWrite()
      )
        return !deny("Ghi danh hoặc quyền học đã thay đổi.");
      n.completedLessons ||= [];
      const lessonKey = `${classOf(n.classId).courseId}:first`;
      if (!n.completedLessons.includes(lessonKey)) {
        n.completedLessons.push(lessonKey);
        n.progress = Math.min(100, (n.progress || 0) + 5);
      }
      commit(
        "Hoàn thành bài mẫu theo enrollment",
        "Đã ghi nhận bài học; lặp thao tác không cộng lại tiến độ.",
      );
      return true;
    }
    return false;
  }
  function checkSeat(memberRole) {
    if (memberRole === "student" && count("student") >= limits().students)
      return deny("Hết learner seats. Membership và lớp hiện có vẫn được giữ.");
    if (
      memberRole === "teacher" &&
      (tenant().type === "personal" || teachingSeats() >= limits().teachers)
    )
      return deny(
        "Cần Organization và còn teacher seats để kích hoạt giáo viên.",
      );
    return true;
  }
  function studentMaySubmit(s, task) {
    if (
      !s ||
      !task ||
      actor()?.role !== "student" ||
      s.memberId !== actor()?.id ||
      !enrolled(task.classId, s.memberId)
    )
      return deny("Bạn chưa được ghi danh vào lớp của bài này.");
    if (
      classOf(task.classId)?.status !== "active" ||
      !["draft", "returned"].includes(s.status)
    )
      return deny("Lớp hoặc bài nộp không còn nhận bài mới.");
    if (Date.parse(task.deadline) < Date.now() && !task.allowLate)
      return deny("Đã quá hạn nộp. Bài này không nhận nộp muộn.");
    if (s.attempt > task.maxAttempts)
      return deny("Đã dùng hết số lần nộp được phép.");
    return canWrite();
  }

  function allowAction(action, target) {
    const { portal } = ctx.scope();
    if (
      [
        "menu",
        "close",
        "portal",
        "student-nav",
        "quiz-answer",
        "flashcard",
        "flip-card",
        "self-study",
        "scroll-courses",
      ].includes(action)
    )
      return true;
    if (action === "nav")
      return (
        allowedPages().includes(target.dataset.page) ||
        deny("Mục này không được cấp cho vai trò hiện tại.")
      );
    if (["open-workspace", "toggle-status"].includes(action))
      return (
        portal === "platform" ||
        deny("Chỉ cổng vận hành nền tảng demo được quản lý trạng thái tenant.")
      );
    if (action === "consult")
      return (
        (tenant().sitePublished && tenant().status === "active") ||
        deny("Website chưa được xuất bản hoặc workspace đang tạm khóa.")
      );
    if (["new-workspace", "upgrade-type", "confirm-upgrade"].includes(action))
      return (
        (role() === "owner" && canWrite({ billing: true })) ||
        deny("Chỉ Owner được đổi mô hình workspace.")
      );
    if (["invite", "new-branch"].includes(action))
      return requireRole(managers());
    if (action === "toggle-course") {
      const c = courseOf(target.dataset.id);
      if (!c || !requireRole(teacher())) return false;
      if (
        c.status !== "published" &&
        !c.chapters.some((ch) => ch.lessons.length)
      )
        return deny("Thêm ít nhất một bài học trước khi xuất bản khóa.");
      return true;
    }
    if (action === "new-course") return requireRole(teacher());
    return canWrite();
  }
  function allowForm(formId) {
    if (formId === "workspace-form") return role() === "owner";
    if (formId === "consult-form")
      return tenant().sitePublished && tenant().status === "active";
    if (
      formId === "invite-form" ||
      formId === "branding-form" ||
      formId === "branch-form"
    )
      return requireRole(managers());
    if (formId === "course-form") return requireRole(teacher());
    return canWrite();
  }
  function handleChange(event) {
    const target = event.target;
    if (target.id === "business-viewer") {
      closeDialog();
      ctx.resetLearningView();
      tenant().viewerId = target.value;
      search = "";
      ctx.persist();
      if (role() === "student") ctx.goPortal("student");
      else if (role() === "accountant") ctx.goPage("tuition");
      else ctx.goPage("overview");
      return true;
    }
    if (["centre-type", "centre-status"].includes(target.id)) {
      if (!platformMode()) return true;
      if (target.id === "centre-type") centreType = target.value;
      else centreStatus = target.value;
      ctx.render();
      $(`#${target.id}`)?.focus();
      return true;
    }
    if (target.id === "billing-scenario") {
      if (
        !requireRole(
          role() === "owner",
          "Chỉ Owner được thử trạng thái hợp đồng.",
          { billing: true },
        )
      )
        return true;
      tenant().billing.status = target.value;
      tenant().billing.mode = ["restricted", "canceled"].includes(target.value)
        ? "read_only"
        : "full";
      commit(
        `Thử trạng thái hợp đồng: ${labels[target.value] || target.value}`,
      );
      return true;
    }
    return false;
  }

  function handleForm(el) {
    if (!el.id.startsWith("b-") && el.id !== "invite-form") return false;
    const data = Object.fromEntries(new FormData(el)),
      t = tenant();
    const error = (text) => {
      const box = el.querySelector(".form-error");
      box.textContent = text;
      box.tabIndex = -1;
      box.focus();
      return true;
    };
    const hasText = (value) =>
      typeof value === "string" && value.trim().length > 0;
    if (el.id.startsWith("b-platform-")) {
      if (!platformMode())
        return error(
          "Chỉ Platform Admin của bạn được quản lý centre toàn nền tảng.",
        );
      if (el.id === "b-platform-create-form") {
        if (
          ![data.name, data.slug, data.ownerName, data.ownerEmail].every(
            hasText,
          ) ||
          !["personal", "organization"].includes(data.type) ||
          !ctx.plans[data.plan]
        )
          return error("Nhập đầy đủ centre, owner, loại và gói hợp lệ.");
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(data.slug))
          return error("Định danh chỉ có chữ thường, số và dấu gạch nối.");
        if (ctx.getTenants().some((t) => t.slug === data.slug.trim()))
          return error("Định danh đã thuộc một centre khác.");
        const centre = ctx.addTenant(
          Object.fromEntries(
            Object.entries(data).map(([key, value]) => [
              key,
              String(value).trim(),
            ]),
          ),
        );
        centre.createdAt = now();
        platformPage = "centres";
        centreQuery = "";
        centreType = "all";
        centreStatus = "all";
        platformCommit(
          centre,
          `Tạo ${centreTypeName(centre)} với owner ${data.ownerName}`,
        );
        return true;
      }
      if (el.id === "b-platform-update-form") {
        const centre = ctx.getTenants().find((t) => t.id === data.centreId);
        if (
          !centre ||
          !hasText(data.name) ||
          !hasText(data.reason) ||
          !ctx.plans[data.plan] ||
          !["active", "suspended", "archived"].includes(data.status) ||
          ![
            "active",
            "trialing",
            "past_due",
            "restricted",
            "canceled",
          ].includes(data.billingStatus)
        )
          return error("Nhập tên, lý do, gói và các trạng thái hợp lệ.");
        const before = `${centre.name} · ${centre.status} · ${centre.plan} · ${centre.billing.status}`;
        if (centre.plan !== data.plan)
          centre.billing.invoices.unshift({
            id: id(),
            plan: ctx.plans[data.plan].name,
            amount: ctx.plans[data.plan].price,
            at: now(),
          });
        centre.name = data.name.trim();
        centre.plan = data.plan;
        centre.status = data.status;
        centre.billing.status = data.billingStatus;
        centre.billing.mode = ["restricted", "canceled"].includes(
          data.billingStatus,
        )
          ? "read_only"
          : "full";
        centre.ai.limit = centre.plan === "free" ? 5 : 30;
        platformCommit(
          centre,
          `${before} → ${centre.name} · ${centre.status} · ${centre.plan} · ${centre.billing.status}. Lý do: ${data.reason.trim()}`,
        );
        return true;
      }
      return true;
    }
    if (!canWrite()) return true;
    if (el.id === "invite-form") {
      if (!managers()) return error("Chỉ Owner/Admin được mời thành viên.");
      if (!hasText(data.name) || !hasText(data.email))
        return error("Nhập tên và email hợp lệ.");
      if (
        !["student", "teacher", "admin", "accountant"].includes(data.role) ||
        (t.type === "personal" && data.role !== "student")
      )
        return error(
          "Personal chỉ mời học viên; chuyển Organization để thêm nhân sự.",
        );
      if (
        t.members.some(
          (m) => m.email.toLowerCase() === data.email.trim().toLowerCase(),
        )
      )
        return error(
          "Email đã tồn tại. Dùng gửi lại/kích hoạt thay vì tạo trùng.",
        );
      t.members.push({
        id: id(),
        name: data.name.trim(),
        email: data.email.trim().toLowerCase(),
        role: data.role,
        status: "invited",
        expiresAt: future(7),
      });
      memberTab = "invites";
      commit(
        `Mời ${data.name.trim()}`,
        "Đã lưu lời mời 7 ngày minh họa. Chưa gửi email hoặc ghi danh lớp.",
      );
      return true;
    }
    if (el.id === "b-class-form") {
      if (!managers()) return error("Bạn không có quyền tạo lớp.");
      if (activeClasses() >= limits().classes)
        return error("Quota lớp đang mở đã đầy.");
      if (
        !courseOf(data.courseId) ||
        !teacherOptions().some(([memberId]) => memberId === data.teacherId)
      )
        return error("Khóa hoặc giáo viên không hợp lệ trong workspace.");
      if (![data.name, data.schedule, data.room, data.time].every(hasText))
        return error("Điền đủ tên lớp, giờ, lịch và hình thức học.");
      const c = {
        id: id(),
        name: data.name.trim(),
        courseId: data.courseId,
        teacherId: data.teacherId,
        teacher: memberOf(data.teacherId).name,
        status: "active",
        students: 0,
        progress: 0,
        time: data.time,
        schedule: data.schedule.trim(),
        room: data.room.trim(),
      };
      t.classes.push(c);
      t.sessions.push({
        id: id(),
        classId: c.id,
        start: future(1),
        status: "scheduled",
        attendance: {},
        charge: "undecided",
        reason: "",
      });
      commit(
        `Tạo lớp ${c.name}`,
        "Lớp mới đã tạo, chưa có học viên. Chọn Quản lý lớp → Ghi danh.",
      );
      return true;
    }
    if (el.id === "b-enroll-form" || el.id === "b-teacher-form") {
      if (!managers())
        return error("Chỉ Owner/Admin được đổi ghi danh hoặc phân công.");
      const c = classOf(data.classId),
        m = memberOf(data.memberId);
      if (!c || c.status !== "active" || !m || m.status !== "active")
        return error("Lớp hoặc membership không còn hoạt động.");
      if (el.id === "b-teacher-form") {
        if (!["teacher", "owner"].includes(m.role))
          return error("Người được chọn không phải giáo viên.");
        c.teacherId = m.id;
        c.teacher = m.name;
      } else {
        if (m.role !== "student" || enrolled(c.id, m.id))
          return error("Học viên không hợp lệ hoặc đã ghi danh.");
        t.enrollments.push({
          id: id(),
          classId: c.id,
          memberId: m.id,
          status: "active",
          progress: 0,
          joinedAt: now(),
        });
      }
      commit(
        `${el.id === "b-teacher-form" ? "Phân công" : "Ghi danh"}: ${m.name} → ${c.name}`,
        "Đã lưu. Ghi danh mới không tự nhận bài cũ; giao bài tiếp theo cho lớp để tiếp tục.",
      );
      return true;
    }
    if (el.id === "b-task-form") {
      const c = classOf(data.classId),
        max = Number(data.maxAttempts);
      if (!teacher() || !canClass(c) || c.status !== "active")
        return error("Bạn không được giao bài cho lớp này.");
      const ns = t.enrollments.filter(
        (n) =>
          n.classId === c.id &&
          n.status === "active" &&
          memberOf(n.memberId)?.status === "active",
      );
      if (!ns.length)
        return error("Ghi danh ít nhất một học viên trước khi giao bài.");
      if (
        !hasText(data.name) ||
        !Number.isInteger(max) ||
        max < 1 ||
        max > 5 ||
        !Number.isFinite(Date.parse(data.deadline)) ||
        Date.parse(data.deadline) <= Date.now()
      )
        return error("Nhập tên, deadline tương lai và số lần nộp từ 1–5.");
      const task = {
        id: id(),
        title: data.name.trim(),
        classId: c.id,
        deadline: new Date(data.deadline).toISOString(),
        maxAttempts: max,
        allowLate: data.allowLate === "on",
        revision: 1,
        xp: 50,
      };
      t.tasks.unshift(task);
      ns.forEach((n) =>
        t.submissions.push({
          id: id(),
          taskId: task.id,
          memberId: n.memberId,
          status: "draft",
          attempt: 1,
          text: "",
          grade: null,
          feedback: "",
          revisions: [],
          awarded: false,
        }),
      );
      commit(`Giao bài ${task.title} cho ${ns.length} học viên`);
      return true;
    }
    if (el.id === "b-submit-form") {
      const s = t.submissions.find((s) => s.id === data.submissionId),
        task = t.tasks.find((task) => task.id === s?.taskId);
      if (!studentMaySubmit(s, task)) return true;
      if (!hasText(data.text)) return error("Nhập nội dung bài làm.");
      s.text = data.text.trim();
      s.status = "submitted";
      s.submittedAt = now();
      commit(
        `Nộp bài ${task.title} · Lần ${s.attempt}`,
        "Đã nộp bài. Giáo viên phụ trách sẽ thấy bài trong hàng chờ.",
      );
      return true;
    }
    if (el.id === "b-grade-form") {
      const s = t.submissions.find((s) => s.id === data.submissionId),
        task = t.tasks.find((task) => task.id === s?.taskId),
        score = Number(data.grade);
      if (
        !s ||
        !task ||
        !teacher() ||
        !canClass(classOf(task.classId)) ||
        !["submitted", "graded"].includes(s.status)
      )
        return error("Bài nộp hoặc quyền chấm không còn hợp lệ.");
      if (
        !hasText(data.grade) ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > 10 ||
        !hasText(data.feedback)
      )
        return error("Điểm từ 0–10 và nhận xét là bắt buộc.");
      if (s.revisions.length && !hasText(data.reason))
        return error("Nhập lý do sửa phản hồi/điểm.");
      if (data.reassign && s.attempt >= task.maxAttempts)
        return error("Đã hết số lần nộp; không thể yêu cầu thêm lần nộp.");
      s.revisions.unshift({
        score,
        feedback: data.feedback.trim(),
        reason: data.reason?.trim() || "",
        actor: actor().name,
        at: now(),
        attempt: s.attempt,
        answer: s.text,
      });
      s.grade = score;
      s.feedback = data.feedback.trim();
      s.status = data.reassign ? "returned" : "graded";
      if (data.reassign) s.attempt++;
      if (!data.reassign && score >= 5 && !s.awarded) {
        s.awarded = true;
        t.learningEvents.push({
          id: id(),
          submissionId: s.id,
          memberId: s.memberId,
          classId: task.classId,
          xp: task.xp,
          at: now(),
        });
      }
      commit(
        `Phản hồi bài ${task.title}: ${score}/10${data.reassign ? " · làm lại" : ""}`,
        "Đã lưu phản hồi có lịch sử. XP đủ điều kiện chỉ cấp một lần trong workspace này.",
      );
      return true;
    }
    if (el.id === "b-lesson-form") {
      const c = courseOf(data.courseId);
      if (!teacher() || !c) return error("Không có quyền sửa khóa học.");
      if (!hasText(data.name) || !hasText(data.text))
        return error("Nhập tên bài và nội dung.");
      c.chapters[0].lessons.push({
        id: id(),
        title: data.name.trim(),
        text: data.text.trim(),
        required: data.required === "on",
      });
      c.revision++;
      c.lessons = c.chapters.reduce((n, ch) => n + ch.lessons.length, 0);
      commit(`Thêm bài học vào ${c.name}, revision ${c.revision}`);
      return true;
    }
    if (el.id === "b-session-form") {
      const s = t.sessions.find((s) => s.id === data.sessionId);
      if (!s || !canClass(classOf(s.classId)))
        return error("Buổi học không thuộc phạm vi của bạn.");
      if (classOf(s.classId)?.status !== "active")
        return error("Lớp đã kết thúc; lịch và điểm danh chỉ xem.");
      if (!["scheduled", "completed", "canceled"].includes(data.status))
        return error("Trạng thái không hợp lệ.");
      if (data.status === "canceled" && !hasText(data.reason))
        return error("Ghi lý do hủy buổi để giữ dấu vết.");
      s.status = data.status;
      s.reason = String(data.reason || "").trim();
      if (
        managers() &&
        ["undecided", "free", "chargeable"].includes(data.charge)
      )
        s.charge = data.charge;
      t.enrollments
        .filter((n) => n.classId === s.classId && n.status === "active")
        .forEach((n) => {
          const status = data[`attendance-${n.memberId}`];
          if (
            ["not_recorded", "present", "absent", "late", "excused"].includes(
              status,
            )
          )
            s.attendance[n.memberId] = status;
        });
      commit("Cập nhật buổi học và điểm danh; quyết định tính phí lưu riêng");
      return true;
    }
    if (["b-invoice-form", "b-payment-form", "b-credit-form"].includes(el.id)) {
      if (!(managers() || role() === "accountant"))
        return error("Bạn không có quyền quản lý học phí.");
      const amount = Number(data.amount);
      if (!Number.isSafeInteger(amount) || amount <= 0)
        return error("Số tiền VND phải là số nguyên dương hợp lệ.");
      if (el.id === "b-invoice-form") {
        const m = memberOf(data.memberId);
        if (
          !m ||
          m.role !== "student" ||
          m.status !== "active" ||
          !hasText(data.name)
        )
          return error("Chọn học viên hoạt động và tên khoản thu.");
        t.invoices.push({
          id: id(),
          memberId: m.id,
          label: data.name.trim(),
          amount,
          credit: 0,
          payments: [],
          adjustments: [],
        });
      } else {
        const invoice = t.invoices.find((i) => i.id === data.invoiceId);
        if (!invoice || amount > outstanding(invoice))
          return error(
            "Số tiền vượt phần còn phải thu. Bản mẫu chưa xử lý tiền thừa/hoàn tiền.",
          );
        if (el.id === "b-payment-form") {
          if (!hasText(data.reference)) return error("Nhập mã tham chiếu.");
          if (
            t.invoices.some((i) =>
              i.payments.some(
                (p) =>
                  p.reference.toLowerCase() ===
                  data.reference.trim().toLowerCase(),
              ),
            )
          )
            return error(
              "Mã tham chiếu đã được ghi nhận. Không phân bổ trùng.",
            );
          invoice.payments.push({
            id: id(),
            amount,
            reference: data.reference.trim(),
            at: now(),
          });
        } else {
          if (!hasText(data.reason)) return error("Nhập lý do điều chỉnh.");
          invoice.credit += amount;
          invoice.adjustments.push({
            amount,
            reason: data.reason.trim(),
            at: now(),
            actor: actor().name,
          });
        }
      }
      commit(
        "Cập nhật sổ học phí minh họa",
        "Đã lưu khoản học phí; báo cáo phí SaaS không thay đổi.",
      );
      return true;
    }
    return false;
  }
  document.addEventListener("input", (event) => {
    if (event.target.id === "centre-search" && platformMode()) {
      centreQuery = event.target.value;
      ctx.render();
      $("#centre-search").focus();
      return;
    }
    if (event.target.id !== "business-search") return;
    search = event.target.value;
    ctx.render();
    const field = $("#business-search");
    field.focus();
  });
  return {
    prepare,
    canWrite,
    allowAction,
    allowForm,
    handleAction,
    handleChange,
    handleForm,
    decorate,
    studentView,
    publicView,
    platformView,
    views: {
      overview,
      classes: classList,
      members: membersView,
      assignments,
      courses: coursesView,
      schedule: scheduleView,
      plans: subscriptions,
      tuition,
      branding: brandingView,
      leads: leadsView,
      ai: aiView,
      audit: auditView,
    },
  };
};
