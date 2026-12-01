import { chromium } from '/usr/local/share/bun-global/node_modules/playwright-core/index.mjs';

const URL = 'http://localhost:3000';
const CHROME_PATH = '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';
const PASSWORD = process.env.EMC_TEST_PW || 'EMC360@County2026';

const ALL_VIEWPORTS = [
  { name: '360', width: 360, height: 800 },
  { name: '375', width: 375, height: 812 },
  { name: '390', width: 390, height: 844 },
  { name: '430', width: 430, height: 932 },
  { name: '768', width: 768, height: 1024 },
  { name: '1024', width: 1024, height: 768 },
  { name: '1366', width: 1366, height: 768 },
  { name: '1920', width: 1920, height: 1080 },
];

const ROLES = [
  { key: 'governor', email: 'governor@elgeyomarakwet.go.ke', sections: ['Development Projects', 'County GIS & Infrastructure', 'Field Verification & GPS', 'Executive Decisions', 'County Performance & Reports', 'Ask EMC 360'] },
  { key: 'deputy_governor', email: 'deputy.governor@elgeyomarakwet.go.ke', sections: ['Development Projects', 'County GIS & Infrastructure', 'Executive Decisions'] },
  { key: 'cecm_water', email: 'cecm.water@elgeyomarakwet.go.ke', sections: ['Projects Management', 'GIS & Infrastructure', 'Field Verification & GPS', 'Staff & Field Officers', 'Facilities & Assets', 'Service Delivery', 'Budget & Expenditure', 'Performance & Analytics', 'Reports', 'Department Users', 'Docket Settings'] },
  { key: 'chief_officer', email: 'co.water@elgeyomarakwet.go.ke', sections: ['Development Projects', 'GIS And Infrastructure', 'Field Verification & GPS', 'Digital Workflows', 'Performance & KPIs', 'Citizen Services'] },
  { key: 'finance_officer', email: 'finance.officer@elgeyomarakwet.go.ke', sections: ['Development Projects', 'Digital Workflows', 'Reports and Analysis'] },
  { key: 'hr_director', email: 'hr.director@elgeyomarakwet.go.ke', sections: ['User Management', 'Ai County Intelligence', 'Notifications'] },
  { key: 'hr_officer', email: 'hr.officer@elgeyomarakwet.go.ke', sections: ['Employee Self-Service', 'Notifications'] },
  { key: 'field_inspector', email: 'inspector.komen@elgeyomarakwet.go.ke', sections: ['All Assigned Projects', 'Field Inspections', 'GIS And Infrastructure'], restrictedCheck: true },
  { key: 'project_manager', email: 'pm.cherono@elgeyomarakwet.go.ke', sections: ['Field Verification & GPS', 'Mobile Field GPS', 'Development Projects', 'Roads & Public Works', 'County Asset Register', 'Disaster & Emergencies'] },
  { key: 'auditor', email: 'internal.audit@elgeyomarakwet.go.ke', sections: ['Security & Assurance', 'Reports and Analysis', 'Operational Monitoring', 'Pilot Readiness'] },
  { key: 'sys_admin', email: 'admin.ict@elgeyomarakwet.go.ke', sections: ['User Management', 'Security & Assurance', 'Operational Monitoring', 'Pilot Readiness', 'Citizen Services', 'Digital Workflows', 'Performance & KPIs'] },
];

async function fetchToken(email) {
  const res = await fetch(`${URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: email, password: PASSWORD }),
  });
  const data = await res.json();
  if (!data?.token) throw new Error(`Login failed for ${email}: ${JSON.stringify(data)}`);
  return data.token;
}

async function measureLayout(page, label, expectBottomNav) {
  return page.evaluate(({ lbl, expectNav }) => {
    const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const main = document.querySelector('main');
    const mainOverflow = main ? main.scrollWidth - main.clientWidth : 0;
    const header = document.querySelector('header');
    const headerRect = header ? header.getBoundingClientRect() : null;
    const headerClipped = headerRect ? header.scrollWidth > headerRect.width + 2 : false;
    const crest = document.querySelector('header img');
    const crestOk = !!(crest && crest.complete && crest.naturalWidth > 0);
    const bottomNav = document.querySelector('nav[aria-label="Mobile Quick Navigation"]');
    const bottomNavRect = bottomNav ? bottomNav.getBoundingClientRect() : null;
    const bottomNavVisible = !!(bottomNavRect && bottomNavRect.height > 0);

    const rechartsSvgs = Array.from(document.querySelectorAll('.recharts-responsive-container .recharts-wrapper > svg'));
    const badSvgs = rechartsSvgs
      .map(s => {
        const r = s.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), winW: window.innerWidth };
      })
      .filter(d => d.w < 100 || d.h < 100 || d.right > d.winW + 2);

    const rawTables = Array.from(document.querySelectorAll('main table')).filter(t => {
      const tw = t.getBoundingClientRect().width;
      const p = t.parentElement;
      const pw = p ? p.getBoundingClientRect().width : window.innerWidth;
      const ox = p ? getComputedStyle(p).overflowX : '';
      return tw > pw + 2 && !ox.includes('auto') && !ox.includes('scroll');
    }).length;

    const stickyHeight = (headerRect ? headerRect.height : 0) + (bottomNavRect ? bottomNavRect.height : 0);
    const stickyRatio = window.innerHeight ? stickyHeight / window.innerHeight : 0;

    return {
      label: lbl,
      docOverflow,
      mainOverflow,
      headerClipped,
      crestOk,
      bottomNavVisible,
      bottomNavOk: expectNav ? bottomNavVisible : !bottomNavVisible,
      stickyRatio: Number(stickyRatio.toFixed(2)),
      badSvgsCount: badSvgs.length,
      badSvgs,
      rawTables,
    };
  }, { lbl: label, expectNav: expectBottomNav });
}

async function run() {
  const tokens = {};
  for (const r of ROLES) {
    tokens[r.key] = await fetchToken(r.email);
  }

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const issues = [];
  const runtimeErrors = [];
  let totalChecks = 0;

  // 1. Audit AuthScreen across 360, 768, 1366
  {
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const page = await context.newPage();
    await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('h1', { timeout: 15000 });
    await page.waitForTimeout(500);
    for (const vp of [{ name: '360', width: 360, height: 800 }, { name: '768', width: 768, height: 1024 }, { name: '1366', width: 1366, height: 768 }]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(250);
      const docOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      totalChecks++;
      if (docOverflow > 0) issues.push({ label: `AuthScreen:${vp.name}`, docOverflow });
    }
    await context.close();
  }

  // 2. Audit ALL 11 authenticated roles across ALL 8 viewports + deep sections
  for (const role of ROLES) {
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const page = await context.newPage();
    await page.addInitScript(t => localStorage.setItem('emc360_auth_token', t), tokens[role.key]);

    const errs = [];
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', e => errs.push(e.message));
    page.on('response', res => {
      if (res.status() === 429 || res.status() >= 500) {
        errs.push(`HTTP ${res.status()} ${res.url()}`);
      }
    });

    await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('header img', { timeout: 15000 });
    await page.waitForTimeout(900);

    // Measure home across all 8 viewports
    for (const vp of ALL_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(220);
      const m = await measureLayout(page, `${role.key}:home:${vp.name}`, vp.width <= 768);
      totalChecks++;
      if (m.docOverflow > 0 || m.mainOverflow > 0 || m.headerClipped || !m.crestOk || !m.bottomNavOk || m.badSvgsCount > 0 || m.rawTables > 0) {
        issues.push(m);
      }
    }

    // Check RBAC isolation for restricted role
    if (role.restrictedCheck) {
      await page.setViewportSize({ width: 360, height: 800 });
      await page.waitForTimeout(150);
      const navButtons = await page.locator('nav[aria-label="Mobile Quick Navigation"] button, aside.sidebar-container button').allInnerTexts();
      const joined = navButtons.join(' | ').toLowerCase();
      if (joined.includes('treasury') || joined.includes('user management') || joined.includes('executive command')) {
        issues.push({ label: `${role.key}:RBAC_LEAK`, navButtons });
      }
    }

    // Traverse every section at 360px and 1366px
    for (const vp of [{ name: '360', width: 360, height: 800 }, { name: '1366', width: 1366, height: 768 }]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);

      for (const sec of role.sections) {
        try {
          if (vp.width <= 768) {
            await page.locator('button[aria-label="Toggle navigation sidebar"]').click();
            await page.waitForTimeout(150);
          }
          const itemBtn = page.locator('aside.sidebar-container button', { hasText: sec }).first();
          if (await itemBtn.isVisible().catch(() => false)) {
            await itemBtn.click();
            await page.waitForTimeout(450);
            const sm = await measureLayout(page, `${role.key}:${sec}:${vp.name}`, vp.width <= 768);
            totalChecks++;
            if (sm.docOverflow > 0 || sm.mainOverflow > 0 || sm.headerClipped || !sm.crestOk || !sm.bottomNavOk || sm.badSvgsCount > 0 || sm.rawTables > 0) {
              issues.push(sm);
            }
          } else if (vp.width <= 768) {
            await page.locator('button[aria-label="Close navigation"]').click().catch(() => {});
          }
        } catch (e) {
          errs.push(`Section click failed (${sec} @ ${vp.name}): ${e.message}`);
        }
      }
    }

    // Field Inspector: explicitly test all 5 tabs in FieldOfficerWorkspace at 360px
    if (role.key === 'field_inspector') {
      await page.setViewportSize({ width: 360, height: 800 });
      await page.locator('nav[aria-label="Mobile Quick Navigation"] button', { hasText: 'Field GPS' }).click();
      await page.waitForTimeout(400);
      for (const tabLabel of ['Progress & Challenges', 'Inspection Report', 'Capture Photo', 'My Submissions & Feedback']) {
        await page.locator('main button', { hasText: tabLabel }).first().click();
        await page.waitForTimeout(250);
        const fm = await measureLayout(page, `field_inspector:tab:${tabLabel}:360`, true);
        totalChecks++;
        if (fm.docOverflow > 0 || fm.mainOverflow > 0 || fm.rawTables > 0) {
          issues.push(fm);
        }
      }
    }

    if (errs.length) {
      runtimeErrors.push({ role: role.key, errs });
    }
    console.log(`Checked role=${role.key} | totalChecks=${totalChecks} | issuesSoFar=${issues.length} | errs=${errs.length}`);
    await context.close();
  }

  await browser.close();

  console.log(`\nSUMMARY TOTAL CHECKS: ${totalChecks}`);
  console.log(`ISSUES FOUND (${issues.length}):`, JSON.stringify(issues, null, 2));
  console.log(`RUNTIME ERRORS (${runtimeErrors.length}):`, JSON.stringify(runtimeErrors, null, 2));

  if (issues.length > 0 || runtimeErrors.length > 0) {
    process.exit(1);
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
