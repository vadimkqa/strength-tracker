/**
 * Store pictures from the real app with sample training data.
 * Usage: npm run build && npm run preview -- --port 4173, then: node scripts/store-screenshots.cjs
 */
const { chromium } = require('playwright');
const fs = require('fs');
const SETS = [
  // App Store 6.9-inch: 1320 × 2868. Google Play phone: 1080 × 1920.
  { folder: 'store/screenshots/ios', width: 440, height: 956, scale: 3 },
  { folder: 'store/screenshots/android', width: 432, height: 768, scale: 2.5 },
];
const NOW = new Date('2026-06-15T16:30:00Z'); // A Monday, the plan's Upper A day.

/** Eight weeks of the chosen plan with small, regular steps. */
async function addHistory(now) {
  const open = indexedDB.open('strength-tracker-v2');
  const db = await new Promise((done, fail) => {
    open.onsuccess = () => done(open.result);
    open.onerror = () => fail(open.error);
  });
  const store = (mode) => db.transaction('state', mode).objectStore('state');
  const wait = (r) =>
    new Promise((done, fail) => {
      r.onsuccess = () => done(r.result);
      r.onerror = () => fail(r.error);
    });
  const data = await wait(store('readonly').get('current'));
  const start = {
    'Bench Press': [70, 2.5],
    'Barbell Row': [60, 2.5],
    'Overhead Press': [40, 1.25],
    'Lat Pulldown': [55, 2.5],
    Squat: [90, 2.5],
    'Romanian Deadlift': [80, 2.5],
    'Leg Press': [140, 5],
    'Hip Thrust': [80, 5],
  };
  const offsets = [0, 1, 3, 4];
  data.history = [];
  for (let week = 8; week >= 1; week--)
    data.trainingProgram.workouts.forEach((w, i) => {
      const finished = now - (week * 7 - offsets[i]) * 86400000;
      data.history.unshift({
        id: `sample-${week}-${i}`,
        name: w.id,
        displayName: w.name,
        week: 'heavy',
        programId: data.activeProgramId,
        started: finished - (58 + i * 3) * 60000,
        finished,
        savedAt: finished,
        restEnd: null,
        restSeconds: null,
        exercises: w.exercises.map((e, n) => {
          const [base, step] = start[e.name] || [16, 0.5];
          const target = e.sets[0];
          return {
            id: `e${n}`,
            name: e.name,
            exerciseKey: e.identity,
            rest: target.restSeconds,
            sets: e.sets.map((s, j) => ({
              id: `s${j}`,
              weight: String(base + step * (8 - week)),
              reps: String(Math.max(target.minReps, target.maxReps - (j > 1 ? 1 : 0))),
              done: true,
              prescription: data.plan[w.id][n][3].setPrescriptions[j],
            })),
          };
        }),
      });
    });
  data.bodyWeights = Array.from({ length: 13 }, (_, i) => ({
    date: new Date(now - (12 - i) * 5 * 86400000).toISOString().slice(0, 10),
    weight: String([82.4, 82.1, 82.3, 81.9, 81.8, 81.4, 81.6, 81.2, 81, 80.9, 80.6, 80.7, 80.4][i]),
    updatedAt: now,
  }));
  await wait(store('readwrite').put(data, 'current'));
  db.close();
}
(async () => {
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  );
  for (const { folder, width, height, scale } of SETS) {
    fs.mkdirSync(folder, { recursive: true });
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: scale,
      isMobile: true,
      hasTouch: true,
      locale: 'en-GB',
      timezoneId: 'Europe/London',
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('dialog', (d) => d.accept());
    await page.clock.install({ time: NOW });
    const save = async (name) => {
      await page.clock.runFor(1500);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${folder}/${name}.jpg`, type: 'jpeg', quality: 92 });
    };
    const tab = async (name) => {
      await page.getByRole('navigation').getByRole('button', { name }).tap();
      await page.clock.runFor(1000);
    };
    const show = (locator) =>
      locator.evaluate((node) => {
        const page = node.closest('.page-scroll');
        page.scrollTo(0, page.scrollTop + node.getBoundingClientRect().top - 60);
      });
    await page.goto('http://127.0.0.1:4173/strength-tracker/');
    await page.getByRole('button', { name: '4 days', exact: true }).tap();
    await save('5-plans');
    await page.getByRole('button', { name: /^Start with/ }).tap();
    await page.getByRole('button', { name: /START WORKOUT/ }).waitFor();
    await page.clock.runFor(1000);
    await page.evaluate(addHistory, NOW.getTime());
    await page.evaluate(
      (at) => localStorage.setItem('strength-tracker-last-backup', String(at)),
      NOW.getTime(),
    );
    await page.reload();
    await page.getByRole('button', { name: /START WORKOUT/ }).waitFor();
    await save('1-today');
    await tab('Progress');
    const muscles = page.getByRole('region', { name: 'Sets per muscle' });
    await muscles.getByRole('button', { name: 'Last week' }).tap();
    await show(muscles);
    await save('3-progress');
    await show(page.getByRole('region', { name: 'Body weight' }));
    await save('6-body-weight');
    await tab('PRs');
    await save('4-records');
    await tab('Train');
    await page.getByRole('button', { name: /START WORKOUT/ }).tap();
    for (let i = 0; i < 2; i++) {
      await page.clock.runFor(2000);
      await page.getByRole('button', { name: 'Log set without timing' }).tap();
    }
    await page.clock.runFor(42000);
    await save('2-workout');
    await context.close();
  }
  await browser.close();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
