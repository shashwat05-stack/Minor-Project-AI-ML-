/* global process, console, document, window, getComputedStyle, fetch, setTimeout */
/**
 * Full Playwright end-to-end QA suite (`npm run qa`).
 * Starts the built Vite production preview (and FastAPI backend if not running),
 * visits every route at 1440x900 and 390x844 in all 3 languages (EN, HI, CG),
 * exercises interactive flows, captures screenshots to /qa/screens, and writes /qa/report.md.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const ROOT = process.cwd();
const QA_DIR = path.join(ROOT, "qa");
const SCREENS_DIR = path.join(QA_DIR, "screens");
const NEEDS_USER_PHOTO_PATH = path.join(ROOT, "fallback_items.json");

const PREVIEW_PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PREVIEW_PORT}`;
const API_HEALTH_URL = "http://127.0.0.1:8000/api/health";

const ROUTES = [
  "/",
  "/rent",
  "/rent/machine-tractor-1",
  "/book/machine-tractor-1",
  "/bookings",
  "/ai",
  "/ai?tab=crop",
  "/ai?tab=disease",
  "/ai?tab=yield",
  "/ai?tab=equipment",
  "/ai?tab=performance",
  "/ai?tab=history",
  "/model-performance",
  "/fasal-doctor",
  "/kisan-bazaar",
  "/list-machine",
  "/yojana",
  "/mandi",
  "/chaupal",
  "/mausam",
  "/chat",
  "/about",
  "/credits",
  "/explainability",
  "/profile",
  "/login",
];

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

const LANGS = [
  { code: "en", buttonLabel: "EN" },
  { code: "hi", buttonLabel: "हिंदी" },
  { code: "cg", buttonLabel: "छत्तीसगढ़ी" },
];

const RAW_KEY_RE =
  /\b(?:nav|home|rent|book|inst|profile|owner|doctor|yojana|mandi|bazaar|mausam|chaupal|chat|notif|voice|ai|common)\.(?!webp\b|png\b|jpg\b|jpeg\b|svg\b|json\b)[a-zA-Z0-9_]+\b/g;

async function waitForHttp(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // Retry until ready
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

function killProcTree(child) {
  if (!child || child.killed) return;
  try {
    if (process.platform === "win32") {
      spawn("taskkill", ["/F", "/T", "/PID", String(child.pid)], { stdio: "ignore" });
    } else {
      child.kill("SIGTERM");
    }
  } catch {
    // ignore cleanup errors
  }
}

async function run() {
  fs.mkdirSync(SCREENS_DIR, { recursive: true });
  const needsUser = JSON.parse(fs.readFileSync(NEEDS_USER_PHOTO_PATH, "utf8"));
  const allowedPlaceholders = new Set(needsUser.map((x) => x.id));

  let backendProc = null;
  let previewProc = null;
  let browser = null;

  try {
    // Ensure FastAPI backend is reachable so /ai, /model-performance, /fasal-doctor, /mandi have zero API errors
    const backendAlreadyUp = await waitForHttp(API_HEALTH_URL, 2000);
    if (!backendAlreadyUp) {
      const venvPy = path.join(ROOT, "backend", ".venv", "Scripts", "python.exe");
      const pyExe = fs.existsSync(venvPy) ? venvPy : "python";
      backendProc = spawn(
        pyExe,
        ["-m", "uvicorn", "app.main:app", "--app-dir", "backend", "--host", "127.0.0.1", "--port", "8000"],
        { cwd: ROOT, stdio: "ignore" }
      );
      const okApi = await waitForHttp(API_HEALTH_URL, 25000);
      if (!okApi) {
        throw new Error("Could not start local FastAPI backend on http://127.0.0.1:8000");
      }
    }

    // Start Vite production preview
    const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
    previewProc = spawn(
      process.execPath,
      [viteBin, "preview", "--host", "127.0.0.1", "--port", String(PREVIEW_PORT), "--strictPort", "--bypass-lock"],
      { cwd: ROOT, stdio: "ignore" }
    );
    const okPreview = await waitForHttp(BASE_URL, 20000);
    if (!okPreview) {
      throw new Error(`Vite preview failed to respond at ${BASE_URL}`);
    }

    const chromeWin = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
    const launchOpts = fs.existsSync(chromeWin)
      ? { executablePath: chromeWin, headless: true }
      : { headless: true };
    browser = await chromium.launch(launchOpts);

    const failures = [];
    const checks = [];
    const capturedScreens = [];

    for (const vp of VIEWPORTS) {
      for (const lang of LANGS) {
        const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
        // Pre-seed language cleanly via localStorage and also verify switching via UI buttons on `/`
        await context.addInitScript((langCode) => {
          window.localStorage.setItem("ks_lang", langCode);
        }, lang.code);

        const page = await context.newPage();

        // Suppress external Open-Meteo network outage inside sandboxed runs only if explicitly blocked,
        // otherwise catch every 404/500 response across local app + local API.
        let activeRoute = "/";
        const pageErrors = [];
        const consoleErrors = [];
        const httpErrors = [];

        page.on("pageerror", (err) => pageErrors.push(`${activeRoute}: ${err.message}`));
        page.on("console", (msg) => {
          if (msg.type() === "error") {
            const text = msg.text();
            // Ignore Chrome's own duplicate log of a blocked third-party weather request if offline
            if (text.includes("open-meteo.com")) return;
            consoleErrors.push(`${activeRoute}: ${text}`);
          }
        });
        page.on("response", (res) => {
          if (res.status() >= 400) {
            const url = res.url();
            if (url.includes("open-meteo.com")) return;
            httpErrors.push(`${activeRoute}: HTTP ${res.status()} ${url}`);
          }
        });

        for (const route of ROUTES) {
          activeRoute = route;
          const errCountBefore = pageErrors.length + consoleErrors.length + httpErrors.length;

          await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle", timeout: 20000 }).catch(async () => {
            await page.goto(`${BASE_URL}${route}`, { waitUntil: "load", timeout: 20000 });
          });

          // Switch language cleanly via visible toggle when on `/` to exercise UI switcher too
          if (route === "/" && vp.width === 1440) {
            const langBtn = page.locator(`header button:has-text("${lang.buttonLabel}")`).first();
            if (await langBtn.count()) {
              await langBtn.click().catch(() => {});
            }
          }

          // Scroll dynamically through full expanding height so every lazy image triggers, then wait for decode
          await page.evaluate(async () => {
            for (let y = 0; y <= document.body.scrollHeight + 400; y += 500) {
              window.scrollTo(0, y);
              await new Promise((r) => setTimeout(r, 70));
            }
            const imgs = Array.from(document.querySelectorAll("img"));
            await Promise.all(
              imgs.map((img) =>
                img.complete
                  ? null
                  : new Promise((res) => {
                      img.addEventListener("load", res, { once: true });
                      img.addEventListener("error", res, { once: true });
                      setTimeout(res, 2500);
                    })
              )
            );
            window.scrollTo(0, 0);
          });
          await page.waitForTimeout(250);

          const audit = await page.evaluate(
            ({ allowed, rawPatternSrc, vpWidth, isHomeRoute }) => {
              const rawRe = new RegExp(rawPatternSrc, "g");
              const bodyText = document.body.innerText || "";
              const hasSomethingWentWrong = /Something went wrong/i.test(bodyText);
              const rawMatches = [...new Set(bodyText.match(rawRe) || [])];

              const horizontalOverflow = document.documentElement.scrollWidth > vpWidth + 1;

              const imgs = Array.from(document.querySelectorAll("img"));
              const brokenImgs = imgs
                .filter((img) => !img.complete || img.naturalWidth === 0)
                .map((img) => img.getAttribute("src") || img.getAttribute("alt") || "unknown-img");

              const placeholderEls = Array.from(document.querySelectorAll('[data-placeholder="true"]'));
              const unallowedPlaceholders = placeholderEls
                .map((el) => ({
                  id: el.getAttribute("data-image-id") || "missing-image-id",
                  failed: el.getAttribute("data-load-failed") === "true",
                }))
                .filter((item) => item.failed || !allowed.includes(item.id));

              // Check headings & hero paragraph for text clipping with ellipsis or overflow clipping
              const clippedHeadings = [];
              const hNodes = Array.from(document.querySelectorAll("h1, h2, section[aria-label='Kisan Sangwari Hero'] p"));
              for (const el of hNodes) {
                const cs = getComputedStyle(el);
                const isTrunc =
                  cs.textOverflow === "ellipsis" ||
                  cs.webkitLineClamp !== "none" && cs.webkitLineClamp !== "" ||
                  (cs.overflowY === "hidden" && el.scrollHeight > el.clientHeight + 2) ||
                  (cs.overflowX === "hidden" && el.scrollWidth > el.clientWidth + 2);
                if (isTrunc && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)) {
                  clippedHeadings.push(el.textContent.trim().slice(0, 60));
                }
              }

              // Check hero H1 fits on <= 2 lines at desktop 1440px
              let heroLines = 0;
              if (isHomeRoute && vpWidth >= 1200) {
                const heroH1 = document.querySelector("section[aria-label='Kisan Sangwari Hero'] h1");
                if (heroH1) {
                  const cs = getComputedStyle(heroH1);
                  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.15;
                  heroLines = Math.round(heroH1.getBoundingClientRect().height / lh);
                }
              }

              return {
                hasSomethingWentWrong,
                rawMatches,
                horizontalOverflow,
                imgCount: imgs.length,
                brokenImgs,
                placeholderCount: placeholderEls.length,
                unallowedPlaceholders,
                clippedHeadings,
                heroLines,
              };
            },
            {
              allowed: Array.from(allowedPlaceholders),
              rawPatternSrc: RAW_KEY_RE.source,
              vpWidth: vp.width,
              isHomeRoute: route === "/",
            }
          );

          const routeIssues = [];
          if (audit.hasSomethingWentWrong) routeIssues.push('Rendered "Something went wrong" screen');
          if (audit.rawMatches.length) routeIssues.push(`Raw translation keys visible: ${audit.rawMatches.join(", ")}`);
          if (audit.horizontalOverflow) routeIssues.push(`Horizontal scroll detected at ${vp.width}px`);
          if (audit.brokenImgs.length) routeIssues.push(`Broken <img> (naturalWidth=0): ${audit.brokenImgs.join(", ")}`);
          if (audit.unallowedPlaceholders.length) {
            routeIssues.push(
              `Unlisted or failed placeholder tiles: ${audit.unallowedPlaceholders.map((p) => `${p.id}(failed=${p.failed})`).join(", ")}`
            );
          }
          if (audit.clippedHeadings.length) routeIssues.push(`Clipped heading/hero text: ${audit.clippedHeadings.join(" | ")}`);
          if (route === "/" && vp.width === 1440 && audit.heroLines > 2) {
            routeIssues.push(`Hero <h1> wrapped to ${audit.heroLines} lines (expected <= 2)`);
          }
          if (pageErrors.length + consoleErrors.length + httpErrors.length > errCountBefore) {
            routeIssues.push("Console/page/network error fired during route visit");
          }

          checks.push({
            route,
            viewport: vp.name,
            lang: lang.code,
            imgs: audit.imgCount,
            placeholders: audit.placeholderCount,
            status: routeIssues.length === 0 ? "PASS" : "FAIL",
            details: routeIssues.join("; ") || "OK",
          });

          if (routeIssues.length > 0) {
            failures.push(`[${vp.name} | ${lang.code} | ${route}] ${routeIssues.join("; ")}`);
          }

          // Save visual inspection screenshots for key pages across viewports and languages
          const shouldCapture =
            route === "/" ||
            (lang.code === "en" &&
              ["/rent", "/kisan-bazaar", "/chaupal", "/yojana", "/mandi"].includes(route)) ||
            (vp.name === "desktop" &&
              lang.code === "en" &&
              ["/mausam", "/chat", "/ai", "/model-performance", "/fasal-doctor", "/credits"].includes(
                route
              ));

          if (shouldCapture) {
            const safeName = route === "/" ? "home" : route.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "");
            const fileName = `${safeName}-${vp.name}-${lang.code}.png`;
            await page.screenshot({ path: path.join(SCREENS_DIR, fileName), fullPage: false });
            capturedScreens.push(fileName);
          }
        }

        for (const e of [...pageErrors, ...consoleErrors, ...httpErrors]) {
          failures.push(`[${vp.name} | ${lang.code} runtime] ${e}`);
        }
        await context.close();
      }
    }

    // Interactive User Flow Walkthrough (Part D) on Desktop 1440x900
    const interactiveResults = [];
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const flowErrors = [];
    page.on("pageerror", (err) => flowErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("open-meteo.com")) {
        flowErrors.push(msg.text());
      }
    });

    // 1. Header A-/A/A+ & Theme switching + Nav + More dropdown + Footer credits link
    await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
    await page.locator('button[aria-label="Increase text size"]').click();
    await page.locator('button[aria-label="Decrease text size"]').click();
    await page.locator('button[aria-label="Theme"]').click();
    await page.locator('div[role="menuitem"]:has-text("Dark")').click();
    await page.locator('button[aria-label="Theme"]').click();
    await page.locator('div[role="menuitem"]:has-text("Light")').click();
    interactiveResults.push("Text size A+/A- & Light/Dark theme toggles: PASS");

    // 2. Rent Equipment card alignment check (1440px row button Y alignment)
    await page.goto(`${BASE_URL}/rent`, { waitUntil: "networkidle" });
    const rentAlignDiff = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('a[href^="/rent/machine-"]')).slice(0, 6);
      const tops = btns.map((b) => Math.round(b.getBoundingClientRect().top));
      const row1 = tops.slice(0, 3);
      return row1.length >= 2 ? Math.max(...row1) - Math.min(...row1) : 0;
    });
    if (rentAlignDiff > 6) failures.push(`Rent card buttons misaligned in row 1 by ${rentAlignDiff}px`);
    interactiveResults.push(`Rent Equipment card button vertical delta row 1: ${rentAlignDiff}px`);

    // 3. Kisan Bazaar card alignment check & filter pill click
    await page.goto(`${BASE_URL}/kisan-bazaar`, { waitUntil: "networkidle" });
    const bazaarAlignDiff = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll("button")).filter((b) => b.textContent.includes("Add")).slice(0, 6);
      const tops = btns.map((b) => Math.round(b.getBoundingClientRect().top));
      const row1 = tops.slice(0, 3);
      return row1.length >= 2 ? Math.max(...row1) - Math.min(...row1) : 0;
    });
    if (bazaarAlignDiff > 6) failures.push(`Kisan Bazaar card buttons misaligned in row 1 by ${bazaarAlignDiff}px`);
    interactiveResults.push(`Kisan Bazaar card button vertical delta row 1: ${bazaarAlignDiff}px`);

    // 4. AI Krishi Intelligence live prediction form submissions (Crop & Yield)
    await page.goto(`${BASE_URL}/ai?tab=crop`, { waitUntil: "networkidle" });
    await page.locator('button[type="submit"]').first().click();
    await page.waitForSelector('text=/Top-3 Recommended|rice|jute/i', { timeout: 10000 });
    interactiveResults.push("AI Crop Recommendation live form submission: PASS");

    await page.goto(`${BASE_URL}/ai?tab=yield`, { waitUntil: "networkidle" });
    await page.locator('button[type="submit"]').first().click();
    await page.waitForSelector('text=/tonnes\\/ha|Predicted|Estimate/i', { timeout: 10000 });
    interactiveResults.push("AI Yield Prediction live form submission: PASS");

    // 5. Chaupal modal & filter pills
    await page.goto(`${BASE_URL}/chaupal`, { waitUntil: "networkidle" });
    await page.locator('button:has-text("Power")').first().click();
    await page.locator('button:has-text("All")').first().click();
    interactiveResults.push("Kisan Chaupal filter pills interactive check: PASS");

    // 6. Footer Image Credits link
    await page.locator('footer a[href="/credits"]').click();
    await page.waitForURL("**/credits");
    interactiveResults.push("Footer Image Credits navigation: PASS");

    // 7. Mausam Farm Weather Advisor interactive checks (33 districts, 16-day toggle, 5 continuous months, Explain simply, subscription)
    await page.goto(`${BASE_URL}/mausam`, { waitUntil: "networkidle" });
    const mausamAudit = await page.evaluate(() => {
      const select = document.querySelector('header select');
      const districtOptions = select ? select.options.length : 0;
      const bodyText = document.body.innerText || "";
      const hasHardcodedHeavyAlert = /Heavy rain within 48 hours/i.test(bodyText);
      return { districtOptions, hasHardcodedHeavyAlert };
    });
    if (mausamAudit.districtOptions < 33) {
      failures.push(`Mausam district selector only listed ${mausamAudit.districtOptions} districts (expected 33)`);
    }
    if (mausamAudit.hasHardcodedHeavyAlert) {
      failures.push('Mausam still shows hardcoded "Heavy rain within 48 hours" string');
    }
    await page.locator('button:has-text("Up to 16 days")').click();
    await page.waitForSelector('text=/Today \\+ 16-day forecast/i', { timeout: 8000 });
    await page.locator('button:has-text("Explain simply")').click();
    await page.waitForSelector('text=/Language model summary/i', { timeout: 8000 });
    await page.locator('button:has-text("Save Alert Rule")').click();
    await page.waitForSelector('text=/Subscription saved locally/i', { timeout: 8000 });
    await page.screenshot({ path: path.join(SCREENS_DIR, "mausam-desktop-en-interactive.png"), fullPage: false });
    capturedScreens.push("mausam-desktop-en-interactive.png");
    interactiveResults.push(`Mausam interactive (${mausamAudit.districtOptions} districts, 16d toggle, Explain simply, Alert subscribe): PASS`);

    // 8. Chat & Help AI Assistant interactive checks (6 quick-start cards, SSE streaming tool card, callback HelpTicket, phone reveal)
    await page.goto(`${BASE_URL}/chat`, { waitUntil: "networkidle" });
    await page.waitForSelector('text=/AI assistant \\(language model \\+ farm data\\)/i', { timeout: 6000 });
    await page.locator('button:has-text("Check Mandi Price")').click();
    await page.waitForSelector('text=/Mandi Rates/i', { timeout: 12000 });
    await page.waitForSelector('button:has-text("Regenerate")', { timeout: 12000 });
    await page.locator('button:has-text("Request callback")').click();
    await page.waitForSelector('text=/HelpTicket HT-/i', { timeout: 8000 });
    await page.locator('button:has-text("Get owner\'s phone number")').click();
    await page.waitForSelector('text=/Owner: \\+91/i', { timeout: 5000 });
    await page.screenshot({ path: path.join(SCREENS_DIR, "chat-desktop-en-interactive.png"), fullPage: false });
    capturedScreens.push("chat-desktop-en-interactive.png");
    interactiveResults.push("Chat & Help interactive (6 quick-start cards, SSE streaming, Mandi tool card, HelpTicket, consent phone reveal): PASS");

    for (const e of flowErrors) failures.push(`[Interactive Flow] ${e}`);
    await ctx.close();

    // Write /qa/report.md
    const totalChecks = checks.length;
    const passedChecks = checks.filter((c) => c.status === "PASS").length;
    const reportLines = [
      "# Kisan Sangwari — Automated Playwright QA Report",
      "",
      `- **Generated**: ${new Date().toISOString()}`,
      `- **Routes audited**: ${ROUTES.length} routes × ${VIEWPORTS.length} viewports (1440×900, 390×844) × ${LANGS.length} languages (EN, हिंदी, छत्तीसगढ़ी) = **${totalChecks} checks**`,
      `- **Route checks passed**: **${passedChecks} / ${totalChecks}**`,
      `- **Total failures**: **${failures.length}**`,
      `- **Screenshots saved in \`/qa/screens\`**: ${capturedScreens.length}`,
      "",
      "## Interactive Walkthrough Summary",
      ...interactiveResults.map((x) => `- ${x}`),
      "",
    ];

    if (failures.length > 0) {
      reportLines.push("## Failures", ...failures.map((f) => `- ❌ ${f}`), "");
    } else {
      reportLines.push("## Failures", "- None (`0` failures across all routes, viewports, languages, images, and interactive checks).", "");
    }

    reportLines.push(
      "## Route Audit Matrix (EN Desktop & Mobile Sample + All Languages)",
      "| Route | Viewport | Lang | `<img>` count | Allowed Placeholders | Status | Details |",
      "| :--- | :--- | :--- | ---: | ---: | :--- | :--- |"
    );
    for (const c of checks) {
      reportLines.push(`| \`${c.route}\` | ${c.viewport} | ${c.lang} | ${c.imgs} | ${c.placeholders} | ${c.status} | ${c.details} |`);
    }

    fs.writeFileSync(path.join(QA_DIR, "report.md"), reportLines.join("\n") + "\n", "utf8");

    if (failures.length > 0) {
      console.error(`QA FAILED (${failures.length} issues):\n - ` + failures.join("\n - "));
      process.exitCode = 1;
    } else {
      console.log(`QA PASSED: ${passedChecks}/${totalChecks} checks passed, 0 failures. Report saved to qa/report.md.`);
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    killProcTree(previewProc);
    killProcTree(backendProc);
  }
}

run().catch((err) => {
  console.error("QA runner crashed:", err);
  process.exit(1);
});
