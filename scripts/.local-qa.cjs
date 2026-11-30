const { chromium } = require(process.env.TEMP + "/linguacraft-browser-qa/node_modules/playwright-core");
const base = "http://localhost:3000";

async function login(browser, email, target, viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await page.goto(`${base}/login?callbackUrl=${encodeURIComponent(target)}`);
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill("LinguaCraft@2026");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await page.waitForURL((url) => url.pathname === target, { timeout: 30000 });
  return { context, page };
}

async function main() {
  const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
  const errors = [];
  try {
    const home = await browser.newPage({ viewport: { width: 390, height: 844 } });
    home.on("pageerror", (error) => errors.push(`home: ${error.message}`));
    await home.goto(base);
    await home.getByRole("heading", { name: /Một không gian để/ }).waitFor();
    const homeOverflow = await home.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    await home.screenshot({ path: process.env.TEMP + "/linguacraft-browser-qa/local-home-new.png", fullPage: true });

    const owner = await login(browser, "teacher@linguacraft.local", "/platform", { width: 1440, height: 900 });
    owner.page.on("pageerror", (error) => errors.push(`platform: ${error.message}`));
    const listResponse = await owner.context.request.get(`${base}/api/platform/tenants`);
    if (listResponse.status() !== 200) throw new Error(`platform GET ${listResponse.status()}`);
    let tenants = (await listResponse.json()).tenants;
    const org = tenants.find((item) => item.slug === "lingua-ha-noi-demo");
    const personal = tenants.find((item) => item.slug === "co-mai-demo");
    if (!org || !personal) throw new Error("Expected local sample centres are missing");
    for (const [tenant, teachingLanguages] of [[org, ["zh", "en", "ja"]], [personal, ["en"]]]) {
      const response = await owner.context.request.patch(`${base}/api/platform/tenants`, { data: {
        id: tenant.id, name: tenant.name, type: tenant.type, plan: tenant.plan,
        status: tenant.status, billingStatus: tenant.billingStatus, teachingLanguages,
        reason: "Cấu hình ngôn ngữ cho LinguaCraft",
      } });
      if (response.status() !== 200) throw new Error(`platform PATCH ${tenant.slug}: ${response.status()} ${await response.text()}`);
    }
    await owner.page.goto(`${base}/centres/lingua-ha-noi-demo/courses`);
    await owner.page.getByRole("heading", { name: "Khoá học của centre" }).waitFor();
    const orgCreate = await owner.context.request.post(`${base}/api/centres/lingua-ha-noi-demo/courses`, { data: { title: "English Foundations", description: "Khoá thử nghiệm tiếng Anh", languageCode: "en", levelLabel: "A1" } });
    if (orgCreate.status() !== 201) throw new Error(`org course create ${orgCreate.status()} ${await orgCreate.text()}`);
    const courseId = (await orgCreate.json()).course.id;
    const student = await login(browser, "student@linguacraft.local", "/centres", { width: 390, height: 844 });
    student.page.on("pageerror", (error) => errors.push(`student: ${error.message}`));
    const crossRead = await student.context.request.get(`${base}/api/centres/lingua-ha-noi-demo/courses`);
    const crossWrite = await student.context.request.post(`${base}/api/centres/lingua-ha-noi-demo/courses`, { data: { title: "Wrong centre", languageCode: "en" } });
    const wrongLanguage = await student.context.request.post(`${base}/api/centres/co-mai-demo/courses`, { data: { title: "Chinese course", languageCode: "zh" } });
    const ownCreate = await student.context.request.post(`${base}/api/centres/co-mai-demo/courses`, { data: { title: "English for Work", languageCode: "en", levelLabel: "B1" } });
    const forbiddenPlatform = await student.context.request.get(`${base}/api/platform/tenants`);
    if ([crossRead.status(), crossWrite.status(), wrongLanguage.status(), ownCreate.status(), forbiddenPlatform.status()].join(",") !== "404,404,400,201,403") {
      throw new Error(`Isolation statuses: ${[crossRead.status(), crossWrite.status(), wrongLanguage.status(), ownCreate.status(), forbiddenPlatform.status()]}`);
    }
    const personalList = await student.context.request.get(`${base}/api/centres/co-mai-demo/courses`);
    if ((await personalList.json()).courses.some((course) => course.id === courseId)) throw new Error("Cross-centre course leaked");
    await student.page.goto(`${base}/centres/co-mai-demo/courses`);
    await student.page.getByText("English for Work").waitFor();
    const courseOverflow = await student.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    await student.page.screenshot({ path: process.env.TEMP + "/linguacraft-browser-qa/local-course-new.png", fullPage: true });
    console.log(JSON.stringify({ home: "ok", courses: "ok", isolation: "ok", homeOverflow, courseOverflow, errors }));
  } finally { await browser.close(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
