/* LinguaCraft UI prototype. Local demo records only; no authentication or server isolation. */
(() => {
  "use strict";
  const VERSION = "linguacraft.prototype.v1";
  const $ = (selector, root = document) => root.querySelector(selector);
  const escape = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );
  const money = (value) => new Intl.NumberFormat("vi-VN").format(value) + "đ";
  const uid = () =>
    globalThis.crypto?.randomUUID?.() ||
    `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const plans = {
    free: {
      name: "Free",
      price: 0,
      students: 10,
      teachers: 1,
      classes: 2,
      storage: "500 MB",
      branding: false,
      branches: false,
    },
    starter: {
      name: "Starter",
      price: 199000,
      students: 50,
      teachers: 1,
      classes: 10,
      storage: "5 GB",
      branding: true,
      branches: false,
    },
    pro: {
      name: "Pro",
      price: 399000,
      students: 200,
      teachers: 5,
      classes: 40,
      storage: "20 GB",
      branding: true,
      branches: false,
    },
    business: {
      name: "Business",
      price: 899000,
      students: 500,
      teachers: 20,
      classes: 100,
      storage: "100 GB",
      branding: true,
      branches: true,
    },
  };
  const paths = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    book: '<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Z"/><path d="M12 5v15"/>',
    class:
      '<path d="m2 8 10-5 10 5-10 5L2 8Z"/><path d="M6 10v7c4 3 8 3 12 0v-7M22 8v7"/>',
    users:
      '<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v2"/>',
    branch:
      '<path d="M3 21V9h8v12M13 21V3h8v18M6 12h2M6 16h2M16 7h2M16 11h2M16 15h2M1 21h22"/>',
    credit:
      '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>',
    brush: '<path d="m14 3 7 7-9 9-7-7 9-9ZM5 12l-2 9 9-2M11 6l7 7"/>',
    code: '<path d="m8 5-6 7 6 7M16 5l6 7-6 7M14 3l-4 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    chart: '<path d="M4 3v18h17M9 16v-5M14 16V7M19 16v-9"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    globe:
      '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    shield:
      '<path d="m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6l8-4Z"/><path d="m8 12 3 3 5-6"/>',
  };
  const icon = (name) =>
    `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.grid}</svg>`;
  const nav = [
    ["overview", "Tổng quan", "grid"],
    ["classes", "Lớp học", "class"],
    ["courses", "Khóa học", "book"],
    ["assignments", "Bài tập", "check"],
    ["schedule", "Lịch & điểm danh", "clock"],
    ["members", "Thành viên & quyền", "users"],
    ["tuition", "Học phí", "credit"],
    ["branches", "Chi nhánh", "branch"],
    ["plans", "Gói dịch vụ", "credit"],
    ["branding", "Thương hiệu", "brush"],
    ["leads", "Đăng ký tư vấn", "globe"],
    ["ai", "AI & hạn mức", "chart"],
    ["audit", "Nhật ký hoạt động", "shield"],
    ["architecture", "Phân tích codebase", "code"],
  ];
  const portalNames = {
    tenant: "Quản lý workspace",
    student: "Cổng học viên",
    public: "Website giới thiệu",
    platform: "Quản trị nền tảng",
  };
  let storageAvailable = true;
  const read = (key) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      storageAvailable = false;
      return null;
    }
  };
  const write = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      storageAvailable = false;
    }
  };
  const studentNames = [
    "Nguyễn Minh Anh",
    "Trần Gia Hân",
    "Lê Hoàng Nam",
    "Phạm Bảo Ngọc",
    "Vũ Khánh Linh",
    "Đỗ Tuấn Kiệt",
    "Ngô Hải Yến",
    "Bùi Đức Anh",
    "Hoàng Ngọc Mai",
    "Lý Thiên An",
    "Mai Quỳnh Chi",
    "Trương Nhật Minh",
  ];
  function seed(id, name, type) {
    const org = type === "organization";
    return {
      id,
      name,
      type,
      slug: id,
      status: "active",
      plan: org ? "business" : "starter",
      color: "#7c0000",
      tagline: org
        ? "Cùng bạn mở cánh cửa đến một ngôn ngữ mới."
        : "Học tiếng Trung thật gần gũi, tiến bộ mỗi ngày.",
      members: [
        {
          id: "owner",
          name: "Nguyễn Thanh Mai",
          email: "mai@example.test",
          role: "owner",
          status: "active",
        },
        ...Array.from({ length: org ? 36 : 12 }, (_, i) => ({
          id: `s${i}`,
          name:
            studentNames[i % 12] +
            (i >= 12 ? ` ${Math.floor(i / 12) + 1}` : ""),
          email: `student${i + 1}@example.test`,
          role: "student",
          status: "active",
        })),
        ...(org
          ? [
              {
                id: "t1",
                name: "Trần Minh Khang",
                email: "khang@example.test",
                role: "teacher",
                status: "active",
              },
              {
                id: "t2",
                name: "Lê Ngọc Hà",
                email: "ha@example.test",
                role: "teacher",
                status: "active",
              },
              {
                id: "a1",
                name: "Phạm Thu An",
                email: "an@example.test",
                role: "admin",
                status: "active",
              },
            ]
          : []),
      ],
      courses: [
        {
          id: "c1",
          name: "HSK 1 · Khởi đầu tiếng Trung",
          level: "HSK 1",
          lessons: 15,
          status: "published",
          glyph: "学",
        },
        {
          id: "c2",
          name: "HSK 3 · Tự tin giao tiếp",
          level: "HSK 3",
          lessons: 20,
          status: "published",
          glyph: "说",
        },
        {
          id: "c3",
          name: "HSK 4 · Chinh phục mục tiêu",
          level: "HSK 4",
          lessons: 24,
          status: "draft",
          glyph: "进",
        },
      ],
      classes: [
        {
          id: "l1",
          name: org ? "HSK 1 · Lớp Hoa Mai" : "HSK 1 · Lớp buổi tối",
          courseId: "c1",
          teacher: "Nguyễn Thanh Mai",
          students: org ? 12 : 6,
          progress: 64,
          status: "active",
          time: "18:00",
          room: org ? "Phòng A.01" : "Trực tuyến",
          schedule: "Thứ 2, 4, 6",
        },
        {
          id: "l2",
          name: "HSK 3 · Giao tiếp thực chiến",
          courseId: "c2",
          teacher: org ? "Trần Minh Khang" : "Nguyễn Thanh Mai",
          students: org ? 14 : 6,
          progress: 42,
          status: "active",
          time: "19:30",
          room: org ? "Phòng A.02" : "Trực tuyến",
          schedule: "Thứ 2, 4, 6",
        },
        ...(org
          ? [
              {
                id: "l3",
                name: "HSK 1 · Lớp cuối tuần",
                courseId: "c1",
                teacher: "Lê Ngọc Hà",
                students: 10,
                progress: 28,
                status: "active",
                time: "09:00",
                room: "Phòng B.01",
                schedule: "Thứ 7, Chủ nhật",
              },
            ]
          : []),
      ],
      branches: org
        ? [
            {
              id: "b1",
              name: "Cơ sở Thảo Điền",
              address: "12 đường số 5, Thảo Điền, TP.HCM",
            },
            {
              id: "b2",
              name: "Cơ sở Bình Thạnh",
              address: "28 đường D5, Bình Thạnh, TP.HCM",
            },
          ]
        : [],
      logs: [
        { text: "Workspace minh họa đã sẵn sàng", time: "Dữ liệu khởi tạo" },
      ],
      progress: 35,
      checklist: [],
      consultations: [],
    };
  }
  function validTenant(value) {
    return (
      value &&
      typeof value.id === "string" &&
      typeof value.name === "string" &&
      ["personal", "organization"].includes(value.type) &&
      Object.hasOwn(plans, value.plan) &&
      [
        "members",
        "courses",
        "classes",
        "branches",
        "logs",
        "checklist",
        "consultations",
      ].every((key) => Array.isArray(value[key])) &&
      /^#[0-9a-f]{6}$/i.test(value.color)
    );
  }
  const initial = [
    seed("minh-chau", "Minh Châu Academy", "organization"),
    seed("co-mai", "Tiếng Trung Cô Mai", "personal"),
  ];
  let index = read(`${VERSION}.index`);
  const ids = Array.isArray(index?.ids)
    ? index.ids.filter(
        (id) => typeof id === "string" && /^[a-zA-Z0-9-]+$/.test(id),
      )
    : initial.map((t) => t.id);
  let tenants = ids
    .map(
      (id) =>
        read(`${VERSION}.tenant.${id}`) || initial.find((t) => t.id === id),
    )
    .filter(validTenant);
  if (!tenants.length) tenants = initial;
  let activeId = tenants.some((t) => t.id === index?.activeId)
    ? index.activeId
    : tenants[0].id;
  let portal = ["platform", "student", "public"].includes(
      location.hash.slice(1),
    )
      ? location.hash.slice(1)
      : "tenant",
    page = "overview",
    query = "",
    filter = "all",
    memberTab = "people",
    menuOpen = false,
    selfStudy = false;
  let lastFocus = null,
    toastTimer;
  const tenant = () => tenants.find((t) => t.id === activeId);
  const plan = () => plans[tenant().plan];
  const roleName = (role) =>
    ({
      owner: "Chủ workspace",
      admin: "Quản trị viên",
      teacher: "Giáo viên",
      student: "Học viên",
      accountant: "Kế toán",
    })[role] || role;
  const roleOptions = (includeOwner = false) =>
    `${includeOwner ? '<option value="owner">Chủ workspace</option>' : ""}<option value="student">Học viên</option>${tenant().type === "organization" ? '<option value="teacher">Giáo viên</option><option value="admin">Quản trị viên</option><option value="accountant">Kế toán</option>' : ""}`;
  const count = (role) =>
    tenant().members.filter((m) => m.role === role).length;
  function persist() {
    tenants.forEach((t) => write(`${VERSION}.tenant.${t.id}`, t));
    write(`${VERSION}.index`, { ids: tenants.map((t) => t.id), activeId });
  }
  function log(text) {
    const current = tenant().members.find((m) => m.id === tenant().viewerId);
    tenant().logs.unshift({
      text,
      actor: current?.name || "Tài khoản demo",
      time: new Date().toLocaleString("vi-VN"),
    });
    tenant().logs = tenant().logs.slice(0, 30);
  }
  function toast(message) {
    const el = $("#toast");
    el.textContent = message;
    el.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("visible"), 4200);
  }
  function canEdit() {
    if (!business.canWrite()) return false;
    if (tenant().status === "suspended") {
      toast("Workspace đang tạm khóa. Mở lại trong cổng Quản trị nền tảng.");
      return false;
    }
    return true;
  }
  const button = (label, action, extra = "", style = "") =>
    `<button type="button" class="button ${style}" data-action="${action}" ${extra}>${label}</button>`;
  const header = (title, subtitle, action = "") =>
    `<div class="page-title"><div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`;
  const badge = (text, color = "") =>
    `<span class="tag ${color}">${escape(text)}</span>`;
  const empty = (title, description) =>
    `<div class="empty"><h2>${title}</h2><p>${description}</p></div>`;
  const stats = (entries) =>
    `<div class="stats">${entries.map(([label, value, note, symbol]) => `<div class="stat"><div class="stat-top">${label}<span class="stat-icon">${icon(symbol)}</span></div><strong>${value}</strong><small>${note}</small></div>`).join("")}</div>`;
  const tableWrap = (content) =>
    `<div class="table-wrap" role="region" aria-label="Bảng dữ liệu, có thể cuộn ngang" tabindex="0">${content}</div>`;
  const courseTitle = (id) =>
    tenant().courses.find((c) => c.id === id)?.name || "Chưa chọn khóa học";
  function classTable(items) {
    if (!items.length)
      return empty(
        "Chưa có lớp học phù hợp",
        "Thử thay đổi bộ lọc hoặc tạo lớp đầu tiên cho workspace.",
      );
    return tableWrap(
      `<table><thead><tr><th>Lớp học</th><th>Học viên</th><th>Tiến độ</th><th>Trạng thái</th><th><span class="sr-only">Thao tác</span></th></tr></thead><tbody>${items.map((c, i) => `<tr><td><div class="course-name"><span class="course-icon ${i % 2 ? "peach" : ""}" aria-hidden="true">${i % 2 ? "说" : "学"}</span><div><strong>${escape(c.name)}</strong><small>${escape(c.teacher)} · ${escape(c.schedule)}</small></div></div></td><td>${c.students} học viên</td><td>${c.progress}%<div class="progress"><span style="width:${Number(c.progress) || 0}%"></span></div></td><td>${badge(c.status === "active" ? "Đang học" : "Đã kết thúc", c.status === "active" ? "" : "grey")}</td><td><button class="table-action" data-action="class-detail" data-id="${escape(c.id)}" aria-label="Xem ${escape(c.name)}">Chi tiết</button></td></tr>`).join("")}</tbody></table>`,
    );
  }
  function overview() {
    const t = tenant(),
      active = t.classes.filter((c) => c.status === "active");
    return (
      header(
        "Chào buổi học mới, Mai!",
        `${escape(t.name)} · Không gian để việc dạy và học cùng phát triển.`,
        button(
          `${icon("check")} Chấm bài ngay`,
          "nav",
          'data-page="assignments"',
        ),
      ) +
      `<section class="teaching-summary"><div><span class="eyebrow">KHÔNG GIAN GIẢNG DẠY</span><h2>Tập trung vào việc dạy. Theo sát từng tiến bộ.</h2><p>${active.length} lớp đang hoạt động · ${assignmentData().filter((a) => a.grade === null).length} bài nộp chờ phản hồi trong workspace này.</p></div>${button(`${icon("plus")} Tạo lớp học`, "new-class", "", "secondary")}</section>` +
      stats([
        [
          "Học viên",
          count("student"),
          `Trong giới hạn ${plan().students} học viên`,
          "users",
        ],
        [
          "Bài tập chờ chấm",
          assignmentData().filter((a) => a.grade === null).length,
          "Phản hồi kịp thời cho học viên",
          "class",
        ],
        [
          "Khóa học",
          t.courses.length,
          `${t.courses.filter((c) => c.status === "published").length} khóa đã xuất bản`,
          "book",
        ],
        [
          "Tỉ lệ hoàn thành TB",
          `${active.length ? Math.round(active.reduce((sum, c) => sum + c.progress, 0) / active.length) : 0}%`,
          "Tiến độ các lớp đang học",
          "chart",
        ],
      ]) +
      `<div class="grid-main"><section class="panel"><div class="panel-head"><div><h2>Bài tập cần chấm</h2><p>Giữ nhịp phản hồi cho từng học viên.</p></div>${button("Xem tất cả", "nav", 'data-page="assignments"', "ghost")}</div>${assignmentRows(true)}</section><section class="panel"><div class="panel-head"><div><h2>Lịch giảng dạy</h2><p>Các khung giờ trong tuần</p></div>${icon("clock")}</div>${
        active.length
          ? active
              .slice(0, 3)
              .map(
                (c, i) =>
                  `<div class="schedule-item"><span class="time">${escape(c.time)}</span><div class="schedule-info ${i % 2 ? "orange" : ""}"><strong>${escape(c.name)}</strong><p>${escape(c.schedule)} · ${escape(c.room)}</p></div></div>`,
              )
              .join("")
          : '<p class="muted small">Tạo một lớp học để bắt đầu xếp lịch.</p>'
      }</section></div>` +
      `<section class="panel"><div class="panel-head"><div><h2>Lớp học của workspace</h2><p>Tiếp nối hành trình của từng học viên.</p></div>${button("Xem tất cả", "nav", 'data-page="classes"', "ghost")}</div>${classTable(t.classes.slice(0, 3))}</section>`
    );
  }
  function assignmentData() {
    const t = tenant();
    if (!Array.isArray(t.assignments))
      t.assignments = t.classes.slice(0, 3).map((c, i) => ({
        id: `work-${i}`,
        title: [
          "Chào hỏi và giới thiệu bản thân",
          "Luyện nghe · Cuộc sống hằng ngày",
          "Ôn từ vựng cuối tuần",
        ][i],
        student: studentNames[i],
        className: c.name,
        grade: null,
        feedback: "",
      }));
    return t.assignments;
  }
  function assignmentRows(pending = false) {
    const rows = assignmentData().filter((a) => !pending || a.grade === null);
    if (!rows.length)
      return empty(
        "Không có bài cần chấm",
        "Bạn đã phản hồi đầy đủ các bài nộp mẫu của workspace.",
      );
    return rows
      .map(
        (a) =>
          `<article class="assignment-row"><span class="assignment-mark">${icon("book")}</span><div><h3>${escape(a.title)}</h3><p>${escape(a.student)} · ${escape(a.className)}</p><span class="tag ${a.grade === null ? "orange" : ""}">${a.grade === null ? "Chờ chấm" : `${a.grade}/10 · Đã phản hồi`}</span></div>${button(a.grade === null ? "Chấm bài" : "Xem điểm", "grade", `data-id="${escape(a.id)}"`, "secondary")}</article>`,
      )
      .join("");
  }
  function assignments() {
    return (
      header(
        "Bài tập",
        "Giao bài, theo dõi bài nộp và phản hồi theo workspace.",
      ) + `<section class="panel">${assignmentRows()}</section>`
    );
  }
  let studentPage = "overview";
  const studentNav = [
    ["overview", "Bảng điều khiển", "grid"],
    ["schedule", "Lịch học", "clock"],
    ["flashcard", "Flashcard", "book"],
    ["assignments", "Bài tập", "check"],
    ["quiz", "Quiz", "grid"],
    ["exam", "Luyện đề", "book"],
    ["writing", "Luyện chữ", "brush"],
  ];
  function studentView() {
    if (studentPage === "overview") return studentPortal();
    const title = studentNav.find((n) => n[0] === studentPage)[1];
    if (studentPage === "schedule")
      return (
        header(title, "Lịch học tại workspace đang chọn.") +
        `<section class="panel">${
          tenant().classes.length
            ? tenant()
                .classes.map(
                  (c) =>
                    `<div class="detail-row"><div><h3>${escape(c.name)}</h3><p>${escape(c.schedule)} · ${escape(c.room)}</p></div><strong>${escape(c.time)}</strong></div>`,
                )
                .join("")
            : empty("Chưa có lịch học", "Các lớp mới sẽ hiển thị tại đây.")
        }</section>`
      );
    if (studentPage === "assignments")
      return (
        header(title, "Bài nộp mẫu của Minh Anh tại workspace đang chọn.") +
        `<section class="panel">${
          assignmentData()
            .filter((a) => a.student === studentNames[0])
            .map(
              (a) =>
                `<article class="assignment-row"><div><h2>${escape(a.title)}</h2><p>${escape(a.className)}</p><p>${a.grade === null ? "Đã nộp · Đang chờ giáo viên phản hồi" : `Điểm: ${a.grade}/10 · ${escape(a.feedback)}`}</p></div></article>`,
            )
            .join("") ||
          empty("Chưa có bài tập", "Bài tập được giao sẽ xuất hiện tại đây.")
        }</section>`
      );
    if (studentPage === "flashcard")
      return (
        header(title, "Ôn tập từ vựng, giữ nhịp học mỗi ngày.") +
        `<section class="panel learning-card"><div class="flashcard">学习</div><p>Một thẻ mẫu để xem trước trải nghiệm ôn từ vựng.</p>${button("Bắt đầu ôn tập", "flashcard", "", "section-space")}</section>`
      );
    if (studentPage === "writing")
      return (
        header(title, "Xem trước luyện viết chữ Hán.") +
        `<section class="panel learning-card"><div class="writing-example" aria-label="Chữ học: 学">学</div><p><strong>xué</strong> · Học</p><p class="muted">Bản xem trước bố cục. Bộ luyện viết Hanzi Writer đã có trong ứng dụng FunChinese.</p></section>`
      );
    return (
      header(
        title,
        studentPage === "exam"
          ? "Xem trước bài luyện HSK 1 · 1 câu minh họa."
          : "Kiểm tra nhanh từ vựng · 1 câu minh họa.",
      ) +
      `<section class="panel learning-card"><span class="tag">HSK 1 · Câu 1/1</span><h2 class="section-space">“你好” có nghĩa là gì?</h2><div class="quiz-options">${["Xin chào", "Cảm ơn", "Tạm biệt"].map((s, i) => button(s, "quiz-answer", `data-correct="${i === 0}"`, "secondary")).join("")}</div><p id="quiz-feedback" role="status" class="section-space"></p></section>`
    );
  }
  function toolbar(placeholder, options) {
    return `<div class="toolbar"><label class="search">${icon("search")}<input id="search" type="search" aria-label="${placeholder}" placeholder="${placeholder}" value="${escape(query)}"></label><select id="filter" class="filter" aria-label="Lọc trạng thái">${options.map(([value, text]) => `<option value="${value}" ${value === filter ? "selected" : ""}>${text}</option>`).join("")}</select></div>`;
  }
  function classList() {
    const items = tenant().classes.filter(
      (c) =>
        c.name
          .toLocaleLowerCase("vi")
          .includes(query.toLocaleLowerCase("vi")) &&
        (filter === "all" || c.status === filter),
    );
    return (
      header(
        "Lớp học",
        "Quản lý lớp, người phụ trách và hành trình học tập.",
        button(`${icon("plus")} Tạo lớp học`, "new-class"),
      ) +
      toolbar("Tìm tên lớp học…", [
        ["all", "Tất cả trạng thái"],
        ["active", "Đang học"],
        ["closed", "Đã kết thúc"],
      ]) +
      `<section class="panel">${classTable(items)}</section>`
    );
  }
  function courseCards(items, context = "tenant") {
    return items.length
      ? `<div class="cards">${items.map((c, i) => `<article class="course-card"><div class="course-cover ${["", "peach", "lilac"][i % 3]}">${badge(c.level, "grey")}<span aria-hidden="true">${escape(c.glyph || "学")}</span></div><div class="course-body"><h3>${escape(c.name)}</h3><p>${c.lessons} bài học · ${context === "tenant" ? "Nội dung riêng của workspace" : "Lộ trình học tiếng Trung"}</p><div class="course-bottom">${badge(c.status === "published" ? "Đã xuất bản" : "Bản nháp", c.status === "published" ? "" : "orange")}${button(context === "student" ? "Bắt đầu học" : context === "public" ? "Tìm hiểu" : "Chi tiết", context === "student" ? "learn" : context === "public" ? "consult" : "course-detail", `data-id="${escape(c.id)}"`, "ghost")}</div></div></article>`).join("")}</div>`
      : empty(
          "Chưa có khóa học",
          "Khóa học mới sẽ xuất hiện tại đây khi được tạo và xuất bản.",
        );
  }
  function courses() {
    const items = tenant().courses.filter(
      (c) =>
        c.name
          .toLocaleLowerCase("vi")
          .includes(query.toLocaleLowerCase("vi")) &&
        (filter === "all" || c.status === filter),
    );
    return (
      header(
        "Khóa học",
        "Xây dựng lộ trình, phát triển nội dung của riêng bạn.",
        button(`${icon("plus")} Tạo khóa học`, "new-course"),
      ) +
      toolbar("Tìm khóa học…", [
        ["all", "Tất cả khóa học"],
        ["published", "Đã xuất bản"],
        ["draft", "Bản nháp"],
      ]) +
      courseCards(items) +
      `<div class="notice section-space">${icon("book")} Ngân hàng từ vựng và đề HSK hệ thống sẽ được dùng chung. Nội dung do workspace tạo cần có phạm vi sở hữu riêng khi tích hợp backend.</div>`
    );
  }
  function members() {
    const t = tenant();
    const permissions = [
      ["Quản lý workspace", "✓", "—", "—", "—", "—"],
      ["Quản lý thành viên", "✓", "✓", "—", "—", "—"],
      ["Tạo khóa học, bài tập", "✓", "✓", "✓", "—", "—"],
      ["Nộp bài tập", "—", "—", "—", "—", "✓"],
      ["Quản lý học phí", "✓", "✓", "—", "✓", "—"],
      ["Quản lý subscription", "✓", "—", "—", "—", "—"],
    ];
    const rows = t.members.filter(
      (m) =>
        (m.name + m.email).toLowerCase().includes(query.toLowerCase()) &&
        (filter === "all" || m.role === filter),
    );
    return (
      header(
        "Thành viên & quyền",
        "Một danh tính, nhiều workspace. Vai trò được xác định trong từng nơi.",
        button(`${icon("plus")} Mời thành viên`, "invite"),
      ) +
      `<div class="tabs" aria-label="Nội dung thành viên"><button class="${memberTab === "people" ? "active" : ""}" data-action="member-tab" data-tab="people" aria-pressed="${memberTab === "people"}">Danh sách thành viên</button><button class="${memberTab === "roles" ? "active" : ""}" data-action="member-tab" data-tab="roles" aria-pressed="${memberTab === "roles"}">Ma trận quyền</button></div>` +
      (memberTab === "roles"
        ? `<div class="notice">Đây là ma trận thiết kế. Backend hiện tại vẫn dùng role teacher/student toàn cục. Giáo viên còn cần được giới hạn theo lớp phụ trách.</div><section class="panel">${tableWrap(`<table class="role-table"><thead><tr><th>Quyền</th><th>Owner</th><th>Admin</th><th>Teacher</th><th>Accountant</th><th>Student</th></tr></thead><tbody>${permissions.map((row) => `<tr>${row.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table>`)}</section>`
        : (t.type === "personal"
            ? `<div class="notice">Personal là workspace kinh doanh của một giáo viên. Để mời thêm giáo viên hoặc nhân viên, hãy chuyển sang Organization trong Gói dịch vụ.</div>`
            : "") +
          toolbar("Tìm tên hoặc email…", [
            ["all", "Tất cả vai trò"],
            ["student", "Học viên"],
            ["teacher", "Giáo viên"],
            ["owner", "Chủ workspace"],
            ["admin", "Quản trị viên"],
            ["accountant", "Kế toán"],
          ]) +
          `<section class="panel">${
            rows.length
              ? tableWrap(
                  `<table><thead><tr><th>Thành viên</th><th>Vai trò</th><th>Trạng thái</th></tr></thead><tbody>${rows
                    .map(
                      (m) =>
                        `<tr><td><div class="course-name"><span class="avatar">${escape(
                          m.name
                            .split(" ")
                            .slice(-2)
                            .map((s) => s[0])
                            .join(""),
                        )}</span><div><strong>${escape(m.name)}</strong><small>${escape(m.email)}</small></div></div></td><td>${escape(roleName(m.role))}</td><td>${badge(m.status === "invited" ? "Lời mời demo" : "Đang hoạt động", m.status === "invited" ? "orange" : "")}</td></tr>`,
                    )
                    .join("")}</tbody></table>`,
                )
              : empty(
                  "Không tìm thấy thành viên",
                  "Thử thay đổi từ khóa hoặc bộ lọc vai trò.",
                )
          }</section>`)
    );
  }
  function branches() {
    const allowed = tenant().type === "organization" && plan().branches;
    return (
      header(
        "Chi nhánh",
        "Tổ chức không gian giảng dạy khi trung tâm lớn lên.",
        allowed ? button(`${icon("plus")} Thêm chi nhánh`, "new-branch") : "",
      ) +
      (allowed
        ? `<div class="cards">${tenant()
            .branches.map(
              (b) =>
                `<article class="panel branch-card">${icon("branch")}<h2 class="section-space">${escape(b.name)}</h2><p>${escape(b.address)}</p>${badge("Đang hoạt động")}</article>`,
            )
            .join(
              "",
            )}</div>${!tenant().branches.length ? empty("Chi nhánh đầu tiên của bạn", "Thêm địa điểm để chuẩn bị mô hình vận hành đa chi nhánh.") : ""}`
        : `<section class="panel empty">${icon("branch")}<h2 class="section-space">Sẵn sàng mở rộng trung tâm?</h2><p>Chi nhánh cần loại workspace Organization và gói Business.<br>Loại workspace hiện tại: ${tenant().type === "personal" ? "Personal" : "Organization"} · Gói ${plan().name}.</p>${button("Xem loại workspace & gói dịch vụ", "nav", 'data-page="plans"')}</section>`)
    );
  }
  function subscriptions() {
    const t = tenant();
    return (
      header(
        "Gói dịch vụ",
        "Chọn tài nguyên phù hợp với nhịp phát triển của bạn.",
      ) +
      `<div class="notice warning">Giá và quota dùng để minh họa thiết kế. Thay đổi gói trong bản mẫu không tạo thanh toán hay subscription thật.</div><section class="panel"><div class="panel-head"><div><h2>${t.type === "personal" ? "Personal · Giáo viên độc lập" : "Organization · Trung tâm ngoại ngữ"}</h2><p>Loại workspace mô tả cách vận hành; gói dịch vụ quyết định giới hạn và tính năng.</p></div>${t.type === "personal" ? button("Chuyển sang Organization", "upgrade-type", "", "secondary") : badge("Nhiều giáo viên & nhân viên")}</div><div class="inline small muted"><span>Học viên: ${count("student")} / ${plan().students}</span><span>·</span><span>Lớp: ${t.classes.length} / ${plan().classes}</span><span>·</span><span>Giáo viên (gồm Owner): ${count("teacher") + count("owner")} / ${t.type === "personal" ? 1 : plan().teachers}</span></div></section><div class="plans section-space">${Object.entries(
        plans,
      )
        .map(
          ([key, p]) =>
            `<article class="plan ${t.plan === key ? "current" : ""}"><div class="inline"><h3>${p.name}</h3>${t.plan === key ? badge("Hiện tại") : ""}</div><div class="price">${money(p.price)}</div><p class="small muted">/ tháng · minh họa</p><ul><li>${p.students} học viên</li><li>${p.classes} lớp học</li><li>${t.type === "personal" ? 1 : p.teachers} giáo viên gồm Owner</li><li>${p.storage} lưu trữ</li><li>${p.branding ? "Thương hiệu riêng" : "Thương hiệu LinguaCraft"}</li><li>${p.branches ? "Đa chi nhánh (Organization)" : "Một không gian vận hành"}</li></ul>${button(t.plan === key ? "Đang sử dụng" : "Chọn gói demo", "change-plan", `data-plan="${key}" ${t.plan === key ? "disabled" : ""}`, t.plan === key ? "secondary" : "")}</article>`,
        )
        .join(
          "",
        )}</div><div class="notice section-space">Phí sử dụng LinguaCraft do giáo viên/trung tâm trả cho nền tảng. Học phí do học viên trả cho workspace là luồng nghiệp vụ riêng.</div>`
    );
  }
  function branding() {
    const t = tenant();
    return (
      header(
        "Thương hiệu của bạn",
        "Để mỗi lần ghé thăm đều mang dấu ấn riêng.",
        button(
          `${icon("globe")} Xem website`,
          "portal",
          'data-portal="public"',
          "secondary",
        ),
      ) +
      (!plan().branding
        ? `<div class="notice warning">Gói Free dùng thương hiệu mặc định. Chọn Starter trở lên để lưu tùy chỉnh.</div>`
        : "") +
      `<div class="two-column"><section class="panel"><form id="branding-form"><label class="field">Tên workspace<input name="name" required maxlength="70" value="${escape(t.name)}"></label><label class="field">Thông điệp giới thiệu<textarea name="tagline" required maxlength="180">${escape(t.tagline)}</textarea></label><div class="form-grid"><label class="field">Màu nhận diện<input type="color" name="color" value="${t.color}"><small>Màu áp dụng cho điểm nhấn website giới thiệu.</small></label><label class="field">Định danh workspace<input name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" required maxlength="40" value="${escape(t.slug)}"><small>Chữ thường, số và dấu gạch nối.</small></label></div><p id="branding-error" class="form-error" role="alert"></p><button class="button" type="submit" ${!plan().branding ? "disabled" : ""}>Lưu thương hiệu</button></form></section><section class="panel"><div class="panel-head"><h2>Website giới thiệu</h2>${badge("Xem trước")}</div><div class="public-hero" style="padding:32px 20px"><div class="public-brand">${escape(t.name)}</div><p style="margin:18px 0">${escape(t.tagline)}</p><div class="inline" style="justify-content:center"><span style="width:30px;height:30px;border-radius:50%;background:${t.color}" aria-label="Màu thương hiệu ${t.color}"></span><span class="small">${escape(t.slug)} · Định danh demo</span></div></div><p class="small muted">Tên miền thật, SSL và xác thực quyền sở hữu domain sẽ cần backend. Không có domain nào được đăng ký từ bản mẫu.</p></section></div>`
    );
  }
  function architecture() {
    const checks = [
      "Thiết kế Tenant và Membership",
      "Phân loại dữ liệu global, tenant và cá nhân",
      "Tenant context + quyền + phạm vi tài nguyên",
      "Migration mở rộng, backfill và rollback",
      "Scope S3, worker, cache và báo cáo",
      "Kiểm thử truy cập chéo tenant",
    ];
    return (
      header(
        "Từ codebase đến nền tảng SaaS",
        "Kết quả đọc mã nguồn · Không phải một phiên quét AI trực tiếp.",
      ) +
      `<div class="notice">Bản mẫu này minh họa trải nghiệm. Dữ liệu được tách theo workspace trong trình duyệt; điều đó không thay thế cô lập dữ liệu và kiểm tra quyền phía server.</div><div class="architecture-grid"><section class="panel"><div class="panel-head"><h2>Nền tảng có thể tái sử dụng</h2>${badge("Đã có trong code")}</div><div class="audit-list"><div class="audit-item"><h3>Next.js API + Prisma/PostgreSQL</h3><p><code>package.json</code> · <code>prisma/schema.prisma</code><br>App Router là backend hiện tại. NestJS trong tài liệu là đề xuất.</p></div><div class="audit-item"><h3>Khóa học, lớp, bài tập và HSK</h3><p><code>src/app/admin</code> · <code>src/app/home/student</code><br>Tái sử dụng luồng học, flashcard, exam, tiến độ và gamification.</p></div><div class="audit-item"><h3>Media S3 và worker nền</h3><p><code>src/lib/media-storage.ts</code><br><code>scripts/exam-worker.ts</code><br>Worker hiện đọc job từ database, chưa phải BullMQ.</p></div></div></section><section class="panel"><div class="panel-head"><h2>SaaS Foundation cần xây</h2>${badge("Chưa triển khai", "orange")}</div><div class="audit-list"><div class="audit-item"><h3>Tenant, Membership và Subscription</h3><p>Schema hiện chưa có Tenant, Membership, Plan, Subscription hoặc tenantId. Tách User toàn cục khỏi vai trò theo workspace.</p></div><div class="audit-item"><h3>Quyền và tài nguyên theo tenant</h3><p><code>src/auth.ts</code> dùng role teacher/student.<br><code>src/app/api/admin/classes/route.ts</code> đang truy vấn danh sách lớp toàn cục.</p></div><div class="audit-item"><h3>Migration bảo toàn việc học độc lập</h3><p>Không buộc học viên cũ gia nhập trung tâm. Kiểm tra quyền ở API, repository, file, worker và dữ liệu báo cáo.</p></div></div></section></div><section class="panel section-space"><div class="panel-head"><div><h2>Lộ trình triển khai</h2><p>Checklist kế hoạch của workspace · Đánh dấu không có nghĩa mã đã được triển khai.</p></div>${badge(`${tenant().checklist.length}/${checks.length} mục đã đánh dấu`, "grey")}</div><div class="steps"><span class="step">Audit</span><span class="step">SaaS Foundation</span><span class="step">Personal MVP</span><span class="step">Subscription</span><span class="step">Organization</span></div><div class="checklist">${checks.map((label, i) => `<label><input type="checkbox" data-check="${i}" ${tenant().checklist.includes(i) ? "checked" : ""}>${label}</label>`).join("")}</div></section>`
    );
  }
  function studentPortal() {
    const t = tenant();
    return (
      header(
        "Học một chút, tiến xa hơn.",
        selfStudy
          ? "Không gian tự học độc lập · Không cần gia nhập trung tâm."
          : `Bạn đang học tại ${escape(t.name)}.`,
        button(
          selfStudy ? "Về lớp của tôi" : "Chuyển sang tự học",
          "self-study",
          "",
          "secondary",
        ),
      ) +
      `<section class="hero student-hero"><div><div class="eyebrow">HÀNH TRÌNH CỦA BẠN</div><h2>Chào Minh Anh,<br>hôm nay mình học gì nhỉ?</h2><p>Đều đặn mỗi ngày là cách bạn chinh phục một ngôn ngữ. Bắt đầu bằng 5 phút ôn từ vựng.</p><div class="section-space">${button("Ôn flashcard", "flashcard", "", "light")}</div></div><div class="hero-art" aria-hidden="true">你好</div></section>` +
      stats([
        ["XP hôm nay", "25 / 50", "Mục tiêu mẫu hằng ngày", "chart"],
        ["Chuỗi học", "7 ngày", "Duy trì thói quen học tập", "check"],
        ["Từ đã ôn", "18", "Dữ liệu minh họa", "book"],
        ["Cấp độ", "HSK 1", "Lộ trình đang học", "class"],
      ]) +
      (selfStudy
        ? `<section class="panel"><h2>Không gian tự học độc lập</h2><p class="muted section-space">Tiếp tục ôn từ vựng hệ thống, không phụ thuộc membership của trung tâm. Dữ liệu tiến độ riêng cần được giữ độc lập trong migration.</p>${button("Luyện từ vựng mẫu", "flashcard", "", "secondary section-space")}</section>`
        : `<div class="panel section-space"><div class="panel-head"><h2>Tiến độ minh họa</h2><strong>${t.progress}%</strong></div><div class="progress" style="max-width:none"><span style="width:${t.progress}%"></span></div></div><h2 class="section-space" style="margin-bottom:20px">Khóa học của workspace</h2>${courseCards(
            t.courses.filter((c) => c.status === "published"),
            "student",
          )}`)
    );
  }
  function publicPortal() {
    const t = tenant();
    return `<div class="portal-caption">Website riêng · ${escape(t.slug)} · Xem trước cục bộ</div><section class="public-hero"><div class="public-brand" style="color:${t.color}">${escape(t.name)}</div><div class="eyebrow section-space">CHẠM ĐẾN MỘT THẾ GIỚI MỚI</div><h1>Tiếng Trung mở lối.<br>Tự tin bước xa.</h1><p>${escape(t.tagline)}</p>${button("Đăng ký tư vấn demo", "consult")} ${button("Khám phá khóa học", "scroll-courses", "", "secondary")}</section><div class="page-title" id="public-courses"><div><h2>Chọn hành trình dành cho bạn</h2><p>Từ những âm đầu tiên đến giao tiếp tự tin.</p></div>${badge(`${t.courses.filter((c) => c.status === "published").length} khóa học`)}</div>${courseCards(
      t.courses.filter((c) => c.status === "published"),
      "public",
    )}<div class="notice section-space">Website demo của ${escape(t.name)}. Đăng ký tư vấn chỉ được lưu trong trình duyệt, không gửi đến trung tâm.</div>`;
  }
  function platformPortal() {
    return (
      header(
        "Tổng quan nền tảng",
        "Cổng minh họa dành cho đội ngũ vận hành LinguaCraft.",
        button(`${icon("plus")} Tạo workspace`, "new-workspace"),
      ) +
      `<div class="notice warning">Chế độ xem Platform Admin là bản mẫu. Bản thật cần tài khoản và quyền quản trị nền tảng riêng.</div>` +
      stats([
        ["Workspace", tenants.length, "Personal & Organization", "branch"],
        [
          "Đang hoạt động",
          tenants.filter((t) => t.status === "active").length,
          "Trạng thái vận hành demo",
          "shield",
        ],
        [
          "Subscription theo tháng",
          money(
            tenants
              .filter((t) => t.status === "active")
              .reduce((sum, t) => sum + plans[t.plan].price, 0),
          ),
          "Tổng giá gói mẫu, không phải doanh thu",
          "credit",
        ],
        [
          "Membership học viên",
          tenants.reduce(
            (sum, t) =>
              sum + t.members.filter((m) => m.role === "student").length,
            0,
          ),
          "Có thể trùng user giữa workspace",
          "users",
        ],
      ]) +
      `<section class="panel"><div class="panel-head"><h2>Workspace trên nền tảng</h2>${badge("Dữ liệu trình duyệt", "grey")}</div>${tableWrap(`<table><thead><tr><th>Workspace</th><th>Loại</th><th>Gói</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>${tenants.map((t) => `<tr><td><strong>${escape(t.name)}</strong><small>${escape(t.slug)}</small></td><td>${t.type === "personal" ? "Personal" : "Organization"}</td><td>${plans[t.plan].name}</td><td>${badge(t.status === "active" ? "Đang hoạt động" : "Tạm khóa", t.status === "active" ? "" : "orange")}</td><td><div class="inline"><button class="table-action" data-action="open-workspace" data-id="${escape(t.id)}">Mở</button><button class="table-action" data-action="toggle-status" data-id="${escape(t.id)}">${t.status === "active" ? "Tạm khóa" : "Kích hoạt"}</button></div></td></tr>`).join("")}</tbody></table>`)}</section><section class="panel section-space"><div class="panel-head"><h2>Hoạt động của workspace đang chọn</h2>${badge(tenant().name, "grey")}</div>${tenant()
        .logs.slice(0, 6)
        .map(
          (l) =>
            `<div class="detail-row"><strong>${escape(l.text)}</strong><span>${escape(l.time)}</span></div>`,
        )
        .join("")}</section>`
    );
  }
  function render(options = {}) {
    business.prepare();
    const t = tenant();
    const views = {
      overview,
      classes: classList,
      courses,
      assignments,
      members,
      branches,
      plans: subscriptions,
      branding,
      architecture,
    };
    Object.assign(views, business.views);
    const view =
      portal === "tenant"
        ? views[page]()
        : portal === "student"
          ? business.studentView(studentPage, studentView)
          : portal === "public"
            ? business.publicView()
            : business.platformView();
    $("#app").innerHTML =
      `<div class="shell ${menuOpen ? "menu-open" : ""}"><button class="mobile-scrim" data-action="menu" aria-label="Fermer menu"></button><aside class="sidebar" aria-label="Navigation principale"><div class="brand"><span class="brand-symbol" aria-hidden="true">L</span><div>LinguaCraft<small>SPACE TO GROW</small></div></div><div class="workspace"><label for="workspace-select">Workspace đang chọn</label><select id="workspace-select">${tenants.map((w) => `<option value="${escape(w.id)}" ${w.id === activeId ? "selected" : ""}>${escape(w.name)}</option>`).join("")}</select><div class="workspace-type">${t.type === "personal" ? "Personal" : "Organization"} · ${plan().name}</div></div><div class="nav-label">KHÔNG GIAN GIẢNG DẠY</div><nav class="nav">${nav.map(([key, label, symbol]) => `<button data-action="nav" data-page="${key}" class="${portal === "tenant" && page === key ? "active" : ""}" ${portal === "tenant" && page === key ? 'aria-current="page"' : ""}>${icon(symbol)}${label}${key === "branches" && (t.type !== "organization" || !plan().branches) ? '<span class="lock">PRO</span>' : ""}</button>`).join("")}</nav><div class="sidebar-bottom"><button class="workspace-create" data-action="new-workspace">+ Tạo workspace mới</button><p class="sidebar-tip">Một nền tảng. Nhiều hành trình.<br>Cùng nhau nuôi dưỡng tri thức.</p><div class="user"><span class="avatar">TM</span><div>Nguyễn Thanh Mai<small>Chủ workspace · Tài khoản demo</small></div></div></div></aside><div class="main"><header class="topbar"><button class="menu-toggle" data-action="menu" aria-label="Mở hoặc đóng menu" aria-expanded="${menuOpen}">${icon("menu")}</button><div class="breadcrumb">Workspace <span aria-hidden="true"> / </span> <strong>${portal === "tenant" ? nav.find((n) => n[0] === page)[1] : portalNames[portal]}</strong></div><div class="top-actions"><span class="demo-badge">Bản mẫu · Dữ liệu minh họa</span><select class="portal-select" id="portal-select" aria-label="Chuyển cổng giao diện">${Object.entries(
        portalNames,
      )
        .map(
          ([key, value]) =>
            `<option value="${key}" ${key === portal ? "selected" : ""}>${value}</option>`,
        )
        .join(
          "",
        )}</select><span class="avatar" aria-label="Tài khoản demo Thanh Mai">TM</span></div></header>${!storageAvailable ? '<div class="storage-warning" role="status">Trình duyệt không cho phép lưu dữ liệu. Thay đổi chỉ có hiệu lực trong phiên này.</div>' : ""}<main class="content" id="content" tabindex="-1">${t.status === "suspended" && portal !== "platform" ? '<div class="notice warning">Workspace đang tạm khóa. Bản mẫu đang ở chế độ chỉ xem.</div>' : ""}${view}<footer class="footer-note">LinguaCraft · Built for teaching, crafted for growth.<br>Bản mẫu cục bộ — chưa kết nối backend multi-tenant.</footer></main></div></div>`;
    $(".shell").classList.toggle("student-shell", portal === "student");
    $(".sidebar").inert = window.innerWidth <= 950 && !menuOpen;
    $(".main").inert = menuOpen && window.innerWidth <= 950;
    $(".nav .lock")?.replaceChildren(document.createTextNode("Business"));
    $(".sidebar").setAttribute("aria-label", "Điều hướng chính");
    document
      .querySelectorAll('span[aria-label^="Màu thương hiệu"]')
      .forEach((el) => el.setAttribute("role", "img"));
    $(".mobile-scrim").setAttribute("aria-label", "Đóng menu");
    $(".brand small").textContent =
      portal === "student" ? "Học tiếng Trung" : "Hệ thống quản lý";
    if (portal === "student") {
      $(".nav-label").textContent = "HỌC TẬP";
      $(".nav").innerHTML = studentNav
        .map(
          ([key, label, symbol]) =>
            `<button data-action="student-nav" data-page="${key}" class="${studentPage === key ? "active" : ""}" ${studentPage === key ? 'aria-current="page"' : ""}>${icon(symbol)}${label}</button>`,
        )
        .join("");
      $(".user").innerHTML =
        '<span class="avatar">MA</span><div>Nguyễn Minh Anh<small>Học viên · Tài khoản demo</small></div>';
      $(".workspace-create").hidden = true;
      $(".top-actions>.avatar").textContent = "MA";
      $(".top-actions>.avatar").setAttribute(
        "aria-label",
        "Học viên demo Minh Anh",
      );
    }
    if (options.searchFocus) {
      const search = $("#search");
      search?.focus();
      search?.setSelectionRange(query.length, query.length);
    }
    business.decorate();
  }
  const dialog = $("#dialog");
  function openDialog(title, description, body) {
    lastFocus = document.activeElement;
    dialog.innerHTML = `<div class="dialog-content"><div class="dialog-head"><div><h2 id="dialog-title">${title}</h2><p>${description}</p></div><button class="close" type="button" data-action="close" aria-label="Đóng hộp thoại">×</button></div>${body}</div>`;
    dialog.showModal();
    const first = dialog.querySelector("input, select, textarea");
    if (first) first.focus();
  }
  function closeDialog() {
    dialog.close();
  }
  dialog.addEventListener("close", () => {
    if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
    else $("#content")?.focus({ preventScroll: true });
  });
  const actions = `<div class="dialog-actions">${button("Hủy", "close", "", "secondary")}<button class="button" type="submit">Lưu demo</button></div>`;
  const form = (id, fields) =>
    `<form id="${id}">${fields}<p class="form-error" id="form-error" role="alert"></p>${actions}</form>`;
  const input = (label, name, type = "text", extra = "") =>
    `<label class="field">${label}<input name="${name}" type="${type}" required maxlength="100" ${extra}></label>`;
  function newClass() {
    if (!canEdit()) return;
    if (tenant().classes.length >= plan().classes)
      return toast(
        "Đã đạt giới hạn lớp của gói hiện tại. Hãy chọn gói cao hơn.",
      );
    if (!tenant().courses.length)
      return toast("Tạo một khóa học trước khi mở lớp.");
    openDialog(
      "Tạo lớp học",
      `Lớp mới thuộc ${escape(tenant().name)}.`,
      form(
        "class-form",
        input(
          "Tên lớp",
          "name",
          "text",
          'placeholder="VD: HSK 2 · Lớp buổi tối"',
        ) +
          `<label class="field">Khóa học<select name="courseId">${tenant()
            .courses.map(
              (c) =>
                `<option value="${escape(c.id)}">${escape(c.name)}</option>`,
            )
            .join(
              "",
            )}</select></label><label class="field">Giáo viên phụ trách<select name="teacher">${tenant()
            .members.filter(
              (m) =>
                ["owner", "teacher"].includes(m.role) && m.status === "active",
            )
            .map(
              (m) =>
                `<option value="${escape(m.name)}">${escape(m.name)}</option>`,
            )
            .join(
              "",
            )}</select></label><div class="form-grid">${input("Giờ bắt đầu", "time", "time", 'value="18:00"')}${input("Lịch học", "schedule", "text", 'value="Thứ 2, 4, 6"')}</div>${input("Phòng học / Hình thức", "room", "text", 'value="Trực tuyến"')}`,
      ),
    );
  }
  function newCourse() {
    if (!canEdit()) return;
    openDialog(
      "Tạo khóa học",
      "Khóa học mới bắt đầu ở trạng thái bản nháp.",
      form(
        "course-form",
        input(
          "Tên khóa học",
          "name",
          "text",
          'placeholder="VD: HSK 2 · Giao tiếp mỗi ngày"',
        ) +
          `<label class="field">Trình độ<select name="level">${[1, 2, 3, 4, 5, 6].map((n) => `<option>HSK ${n}</option>`).join("")}</select></label>`,
      ),
    );
  }
  function invite() {
    if (!canEdit()) return;
    openDialog(
      "Mời thành viên",
      "Lời mời minh họa được lưu cục bộ. Không gửi email thật.",
      form(
        "invite-form",
        input("Họ và tên", "name") +
          input(
            "Email minh họa",
            "email",
            "email",
            'placeholder="hocvien@example.test"',
          ) +
          `<label class="field">Vai trò trong workspace<select name="role">${roleOptions()}</select></label>`,
      ),
    );
  }
  function newWorkspace() {
    openDialog(
      "Không gian mới, hành trình mới",
      "Bạn là Owner của workspace mới. Dữ liệu hiện có được giữ nguyên.",
      form(
        "workspace-form",
        input(
          "Tên workspace",
          "name",
          "text",
          'placeholder="VD: Tiếng Trung Cô Lan"',
        ) +
          `<label class="field">Loại workspace<select name="type"><option value="personal">Personal — Một giáo viên độc lập</option><option value="organization">Organization — Trung tâm, nhiều giáo viên</option></select><small>Personal không phải tài khoản học viên cá nhân.</small></label><label class="field">Gói khởi đầu<select name="plan">${Object.entries(
            plans,
          )
            .map(
              ([key, p]) =>
                `<option value="${key}">${p.name} · ${money(p.price)}/tháng (demo)</option>`,
            )
            .join("")}</select></label>`,
      ),
    );
  }
  function courseDetail(id) {
    const c = tenant().courses.find((x) => x.id === id);
    if (!c) return;
    openDialog(
      escape(c.name),
      "Chi tiết nội dung trong workspace đang chọn.",
      `<div class="detail-row"><span>Trình độ</span><strong>${escape(c.level)}</strong></div><div class="detail-row"><span>Bài học demo</span><strong>${c.lessons}</strong></div><div class="detail-row"><span>Trạng thái</span>${badge(c.status === "published" ? "Đã xuất bản" : "Bản nháp")}</div><div class="notice section-space">Trình soạn bài thực tế sẽ tái sử dụng Course / Chapter / Lesson của codebase. Bản mẫu cho phép thay đổi trạng thái xuất bản.</div><div class="dialog-actions">${button(c.status === "published" ? "Chuyển về bản nháp" : "Xuất bản demo", "toggle-course", `data-id="${escape(id)}"`)}${button("Đóng", "close", "", "secondary")}</div>`,
    );
  }
  function classDetail(id) {
    const c = tenant().classes.find((x) => x.id === id);
    if (!c) return;
    openDialog(
      escape(c.name),
      escape(courseTitle(c.courseId)),
      `<div class="detail-row"><span>Giáo viên</span><strong>${escape(c.teacher)}</strong></div><div class="detail-row"><span>Lịch học</span><strong>${escape(c.schedule)} · ${escape(c.time)}</strong></div><div class="detail-row"><span>Địa điểm</span><strong>${escape(c.room)}</strong></div><div class="detail-row"><span>Học viên demo</span><strong>${c.students}</strong></div><div class="detail-row"><span>Tiến độ minh họa</span><strong>${c.progress}%</strong></div><div class="dialog-actions">${button(c.status === "active" ? "Kết thúc lớp demo" : "Mở lại lớp demo", "toggle-class", `data-id="${escape(id)}"`, "secondary")}${button("Đóng", "close")}</div>`,
    );
  }
  function flashcard() {
    openDialog(
      "Flashcard · Từ vựng hệ thống",
      "Thử một thẻ mẫu từ không gian học độc lập.",
      `<div class="learning-card"><div class="flashcard">学习</div><p id="flash-answer" hidden><strong>xuéxí</strong> · Học tập<br>我喜欢学习中文。<br>Tôi thích học tiếng Trung.</p><div class="dialog-actions" style="justify-content:center">${button("Lật thẻ", "flip-card")}${button("Hoàn tất", "close", "", "secondary")}</div></div>`,
    );
  }
  function consult(id) {
    if (!canEdit()) return;
    const course = tenant().courses.find((c) => c.id === id);
    openDialog(
      "Đăng ký tư vấn demo",
      `${escape(tenant().name)} · Thông tin chỉ lưu trên trình duyệt.`,
      form(
        "consult-form",
        input("Họ và tên", "name") +
          input("Email minh họa", "email", "email") +
          `<label class="field">Khóa học quan tâm<select name="courseId"><option value="">Tư vấn lộ trình chung</option>${tenant()
            .courses.filter((c) => c.status === "published")
            .map(
              (c) =>
                `<option value="${escape(c.id)}" ${course?.id === c.id ? "selected" : ""}>${escape(c.name)}</option>`,
            )
            .join("")}</select></label>`,
      ),
    );
  }
  function goPage(next) {
    page = next;
    portal = "tenant";
    try {
      history.replaceState(null, "", "#tenant");
    } catch {
      /* direct-file preview fallback */
    }
    query = "";
    filter = "all";
    menuOpen = false;
    render();
    $("#content").focus();
    window.scrollTo(0, 0);
  }
  function goPortal(next) {
    portal = next;
    try {
      history.replaceState(null, "", `#${next}`);
    } catch {
      /* direct-file preview fallback */
    }
    if (next === "student") studentPage = "overview";
    menuOpen = false;
    render();
    $("#content").focus();
    window.scrollTo(0, 0);
  }
  document.addEventListener("click", (event) => {
    const target = event.target.closest("[data-action]");
    if (!target) return;
    const { action, id } = target.dataset;
    if (business.handleAction(action, target)) return;
    if (!business.allowAction(action, target)) return;
    if (action === "menu") {
      menuOpen = !menuOpen;
      render();
      (menuOpen ? $("#workspace-select") : $(".menu-toggle"))?.focus();
      return;
    }
    if (action === "close") return closeDialog();
    if (action === "nav") return goPage(target.dataset.page);
    if (action === "student-nav") {
      studentPage = target.dataset.page;
      menuOpen = false;
      render();
      $("#content").focus();
      return;
    }
    if (action === "quiz-answer") {
      $("#quiz-feedback").textContent =
        target.dataset.correct === "true"
          ? "Chính xác! 你好 = Xin chào."
          : "Chưa đúng. Thử lại nhé!";
      return;
    }
    if (action === "grade") {
      const a = assignmentData().find((x) => x.id === id);
      if (!a) return;
      return openDialog(
        "Phản hồi bài nộp",
        escape(a.title),
        form(
          "grade-form",
          `<input type="hidden" name="assignmentId" value="${escape(id)}"><p class="notice">Bài mẫu: 你好！我叫明安。我喜欢学习中文。</p><label class="field">Điểm / 10<input name="grade" type="number" min="0" max="10" step="0.5" required value="${a.grade ?? ""}"></label><label class="field">Nhận xét<textarea name="feedback" required maxlength="500">${escape(a.feedback)}</textarea></label>`,
        ),
      );
    }
    if (action === "portal") return goPortal(target.dataset.portal);
    if (action === "new-class") return newClass();
    if (action === "new-course") return newCourse();
    if (action === "invite") return invite();
    if (action === "new-workspace") return newWorkspace();
    if (action === "class-detail") return classDetail(id);
    if (action === "course-detail") return courseDetail(id);
    if (action === "member-tab") {
      memberTab = target.dataset.tab;
      query = "";
      filter = "all";
      return render();
    }
    if (action === "flashcard") return flashcard();
    if (action === "flip-card") {
      $("#flash-answer").hidden = !$("#flash-answer").hidden;
      target.textContent = $("#flash-answer").hidden ? "Lật thẻ" : "Ẩn nghĩa";
      return;
    }
    if (action === "self-study") {
      selfStudy = !selfStudy;
      return render();
    }
    if (action === "consult") return consult(id);
    if (action === "scroll-courses")
      return $("#public-courses").scrollIntoView({ behavior: "auto" });
    if (action === "open-workspace") {
      activeId = id;
      persist();
      return goPage("overview");
    }
    if (action === "toggle-status") {
      const t = tenants.find((x) => x.id === id);
      if (!t) return;
      t.status = t.status === "active" ? "suspended" : "active";
      t.logs.unshift({
        text:
          t.status === "active"
            ? "Kích hoạt workspace demo"
            : "Tạm khóa workspace demo",
        time: new Date().toLocaleString("vi-VN"),
      });
      persist();
      render();
      return toast("Đã cập nhật trạng thái workspace demo.");
    }
    if (action === "learn") {
      const c = tenant().courses.find((x) => x.id === id);
      if (!c) return;
      return openDialog(
        escape(c.name),
        "Bài học mẫu · Chào hỏi bằng tiếng Trung",
        `<div class="learning-card"><div class="flashcard">你好</div><p><strong>Nǐ hǎo</strong> — Xin chào</p><p class="muted section-space">Thử nói câu chào và ghi nhận một bước tiến nhỏ.</p></div><div class="dialog-actions">${button("Hoàn thành bài mẫu", "complete-lesson")}</div>`,
      );
    }
    if (!canEdit()) return;
    if (action === "complete-lesson") {
      tenant().progress = Math.min(100, tenant().progress + 5);
      log("Hoàn thành bài học mẫu");
      persist();
      closeDialog();
      render();
      return toast("Đã cập nhật tiến độ minh họa +5%.");
    }
    if (action === "toggle-course") {
      const c = tenant().courses.find((x) => x.id === id);
      if (!c) return;
      c.status = c.status === "published" ? "draft" : "published";
      log(`Đổi trạng thái khóa học: ${c.name}`);
      persist();
      closeDialog();
      render();
      return toast("Đã đổi trạng thái khóa học demo.");
    }
    if (action === "toggle-class") {
      const c = tenant().classes.find((x) => x.id === id);
      if (!c) return;
      c.status = c.status === "active" ? "closed" : "active";
      log(`Đổi trạng thái lớp: ${c.name}`);
      persist();
      closeDialog();
      render();
      return toast("Đã đổi trạng thái lớp demo.");
    }
    if (action === "upgrade-type") {
      return openDialog(
        "Chuyển sang Organization",
        "Giữ nguyên lớp, khóa học và thành viên hiện có.",
        `<div class="notice">Loại workspace sẽ thành Organization. Gói ${plan().name} và quota giữ nguyên; có thể cần đổi gói để thêm giáo viên hoặc chi nhánh.</div><div class="dialog-actions">${button("Hủy", "close", "", "secondary")}${button("Xác nhận chuyển đổi demo", "confirm-upgrade")}</div>`,
      );
    }
    if (action === "confirm-upgrade") {
      tenant().type = "organization";
      log("Chuyển Personal sang Organization");
      persist();
      closeDialog();
      render();
      return toast(
        "Workspace đã chuyển sang Organization; dữ liệu được giữ nguyên.",
      );
    }
    if (action === "change-plan") {
      const next = plans[target.dataset.plan];
      if (
        count("student") > next.students ||
        tenant().classes.length > next.classes ||
        count("owner") + count("teacher") > next.teachers
      )
        return toast(
          "Dữ liệu hiện có vượt quota gói này. Chọn gói có giới hạn phù hợp.",
        );
      if (tenant().branches.length > 1 && !next.branches)
        return toast(
          "Workspace có nhiều chi nhánh. Gói được chọn không hỗ trợ đa chi nhánh.",
        );
      return openDialog(
        `Chọn gói ${next.name}`,
        "Thay đổi này chỉ áp dụng trong bản mẫu, không thu tiền.",
        `<div class="notice">${money(next.price)}/tháng · ${next.students} học viên · ${next.classes} lớp.<br>Loại workspace ${tenant().type === "personal" ? "Personal" : "Organization"} giữ nguyên.</div><div class="dialog-actions">${button("Hủy", "close", "", "secondary")}${button("Áp dụng gói demo", "confirm-plan", `data-plan="${target.dataset.plan}"`)}</div>`,
      );
    }
    if (action === "confirm-plan") {
      tenant().plan = target.dataset.plan;
      log(`Đổi gói demo: ${plan().name}`);
      persist();
      closeDialog();
      render();
      return toast("Đã thay đổi gói minh họa. Không phát sinh thanh toán.");
    }
    if (action === "new-branch") {
      if (tenant().type !== "organization" || !plan().branches)
        return toast("Cần Organization và gói Business.");
      return openDialog(
        "Thêm chi nhánh",
        "Thông tin vận hành trong workspace hiện tại.",
        form(
          "branch-form",
          input("Tên chi nhánh", "name") + input("Địa chỉ minh họa", "address"),
        ),
      );
    }
  });
  document.addEventListener("change", (event) => {
    if (business.handleChange(event)) return;
    if (event.target.id === "workspace-select") {
      activeId = event.target.value;
      studentPage = "overview";
      selfStudy = false;
      query = "";
      filter = "all";
      persist();
      render();
      toast(`Đã chuyển sang ${tenant().name}.`);
    }
    if (event.target.id === "portal-select") goPortal(event.target.value);
    if (event.target.id === "filter") {
      filter = event.target.value;
      render();
      $("#filter")?.focus();
    }
    if (event.target.matches("[data-check]")) {
      if (!canEdit()) {
        event.target.checked = !event.target.checked;
        return;
      }
      const check = Number(event.target.dataset.check);
      tenant().checklist = event.target.checked
        ? [...new Set([...tenant().checklist, check])]
        : tenant().checklist.filter((x) => x !== check);
      persist();
      render();
      document.querySelector(`[data-check="${check}"]`)?.focus();
    }
  });
  document.addEventListener("input", (event) => {
    if (event.target.id === "search") {
      query = event.target.value;
      render({ searchFocus: true });
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menuOpen) {
      menuOpen = false;
      render();
      $(".menu-toggle")?.focus();
    }
  });
  window.addEventListener("resize", () => {
    $(".sidebar").inert = window.innerWidth <= 950 && !menuOpen;
    $(".main").inert = menuOpen && window.innerWidth <= 950;
  });
  document.addEventListener("submit", (event) => {
    const el = event.target;
    if (!(el instanceof HTMLFormElement)) return;
    event.preventDefault();
    if (business.handleForm(el)) return;
    if (!business.allowForm(el.id)) return;
    if (el.id !== "workspace-form" && !canEdit()) return;
    const data = Object.fromEntries(
      [...new FormData(el)].map(([key, value]) => [key, String(value).trim()]),
    );
    const error = (message) => {
      const node = el.querySelector(".form-error");
      if (node) {
        node.textContent = message;
        node.setAttribute("tabindex", "-1");
        node.focus();
      }
    };
    if (data.name !== undefined && !data.name)
      return error("Vui lòng nhập tên, không chỉ khoảng trắng.");
    const t = tenant();
    if (el.id === "grade-form") {
      const a = assignmentData().find((x) => x.id === data.assignmentId);
      const score = Number(data.grade);
      if (
        !a ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > 10 ||
        !data.feedback
      )
        return error("Nhập điểm từ 0 đến 10 và nhận xét.");
      a.grade = score;
      a.feedback = data.feedback;
      log(`Chấm bài: ${a.title}`);
    } else if (el.id === "class-form") {
      if (t.classes.length >= plan().classes)
        return error("Đã đạt giới hạn lớp của gói hiện tại.");
      if (!t.courses.some((c) => c.id === data.courseId))
        return error("Khóa học không thuộc workspace này.");
      if (!data.schedule || !data.room)
        return error("Vui lòng điền lịch học và địa điểm.");
      t.classes.push({
        id: uid(),
        name: data.name,
        courseId: data.courseId,
        teacher: data.teacher,
        students: 0,
        progress: 0,
        status: "active",
        time: data.time,
        room: data.room,
        schedule: data.schedule,
      });
      log(`Tạo lớp: ${data.name}`);
    } else if (el.id === "course-form") {
      t.courses.push({
        id: uid(),
        name: data.name,
        level: data.level,
        lessons: 0,
        status: "draft",
        glyph: "学",
      });
      log(`Tạo khóa học: ${data.name}`);
    } else if (el.id === "invite-form") {
      if (
        t.members.some(
          (m) => m.email.toLowerCase() === data.email.toLowerCase(),
        )
      )
        return error(
          "Email này đã là thành viên hoặc đang được mời trong workspace.",
        );
      if (data.role === "student" && count("student") >= plan().students)
        return error("Đã đạt quota học viên. Hãy nâng gói trước khi mời thêm.");
      if (t.type === "personal" && data.role !== "student")
        return error(
          "Personal chỉ hỗ trợ một giáo viên là Owner. Chuyển Organization để thêm nhân sự.",
        );
      if (
        data.role === "teacher" &&
        count("teacher") + count("owner") >= plan().teachers
      )
        return error("Đã đạt quota giáo viên của gói hiện tại.");
      t.members.push({
        id: uid(),
        name: data.name,
        email: data.email.toLowerCase(),
        role: data.role,
        status: "invited",
      });
      log(`Tạo lời mời demo: ${data.name}`);
    } else if (el.id === "workspace-form") {
      if (tenants.some((w) => w.name.toLowerCase() === data.name.toLowerCase()))
        return error("Tên workspace đã tồn tại trong bản mẫu.");
      const id = uid();
      const next = seed(id, data.name, data.type);
      next.members = [next.members[0]];
      next.courses = [];
      next.classes = [];
      next.branches = [];
      next.progress = 0;
      next.plan = data.plan;
      next.slug = `workspace-${id.slice(0, 8)}`;
      tenants.push(next);
      activeId = id;
      portal = "tenant";
      page = "overview";
    } else if (el.id === "branch-form") {
      if (t.type !== "organization" || !plan().branches)
        return error("Cần Organization và gói Business.");
      if (!data.address) return error("Vui lòng nhập địa chỉ chi nhánh.");
      t.branches.push({ id: uid(), name: data.name, address: data.address });
      log(`Tạo chi nhánh: ${data.name}`);
    } else if (el.id === "branding-form") {
      if (!plan().branding)
        return error("Gói hiện tại chưa hỗ trợ tùy chỉnh thương hiệu.");
      if (!data.tagline) return error("Vui lòng nhập thông điệp giới thiệu.");
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(data.slug))
        return error("Định danh chỉ gồm chữ thường, số và dấu gạch nối.");
      if (tenants.some((w) => w.id !== activeId && w.slug === data.slug))
        return error("Định danh đã được workspace khác sử dụng.");
      if (!/^#[0-9a-f]{6}$/i.test(data.color))
        return error("Màu không hợp lệ.");
      Object.assign(t, {
        name: data.name,
        tagline: data.tagline,
        color: data.color,
        slug: data.slug,
      });
      log("Cập nhật thương hiệu");
    } else if (el.id === "consult-form") {
      t.consultations.push({ id: uid(), ...data });
      log(`Đăng ký tư vấn demo: ${data.name}`);
    } else return;
    persist();
    if (dialog.open) closeDialog();
    render();
    toast(
      el.id === "invite-form"
        ? "Đã lưu lời mời demo. Không gửi email thật."
        : el.id === "consult-form"
          ? "Đã lưu yêu cầu tư vấn trong trình duyệt. Không gửi thông tin ra ngoài."
          : storageAvailable
            ? "Đã lưu thay đổi trong bản mẫu."
            : "Đã cập nhật trong phiên hiện tại. Trình duyệt không cho phép lưu lâu dài.",
    );
  });
  const business = window.createLinguaBusiness({
    tenant,
    getTenants: () => tenants,
    addTenant: (data) => {
      const next = seed(uid(), data.name, data.type);
      next.members = [
        { ...next.members[0], name: data.ownerName, email: data.ownerEmail },
      ];
      next.courses = [];
      next.classes = [];
      next.branches = [];
      next.progress = 0;
      next.plan = data.plan;
      next.slug = data.slug;
      next.logs = [];
      tenants.push(next);
      return next;
    },
    plans,
    escape,
    icon,
    button,
    header,
    badge,
    empty,
    stats,
    tableWrap,
    form,
    input,
    openDialog,
    closeDialog,
    persist,
    log,
    toast,
    render,
    goPage,
    goPortal,
    baseBranding: branding,
    resetLearningView: () => {
      selfStudy = false;
      studentPage = "overview";
    },
    scope: () => ({ portal, page, selfStudy }),
  });
  business.prepare();
  persist();
  render();
})();
