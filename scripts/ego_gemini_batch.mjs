/**
 * Template: Batch generate & download reference-locked videos via Gemini Web Agent in ego(lite).
 *
 * Usage (Windows PowerShell / Bash):
 *   ego-browser nodejs -e "await import('file:///path/to/ego_gemini_batch.mjs')"
 */
const fs = await import("node:fs/promises");

const SPACE_NAME = "MV-Gemini-Batch";

// Configure your shot jobs here (up to 5 standalone PNG/JPG reference images per shot)
const JOBS = [
  {
    name: "shot_01_example",
    files: [
      "/abs/path/to/project/frames/shot_01_keyframe.jpg",
      "/abs/path/to/project/refs/character_a.png",
      "/abs/path/to/project/refs/character_b.png",
    ],
    prompt:
      "Based on the uploaded reference images (image 1 as opening frame composition, images 2-3 as character turnarounds), generate a 16:9 widescreen stylized 3D animated video: smooth gentle camera push-in, natural expressions and subtle motion, warm lighting, no text, no subtitles, no watermarks.",
    out: "/abs/path/to/project/clips/shot_01.mp4",
  },
];

const task = await createTaskSpace(SPACE_NAME);
const page = task.page("p1");
await page.goto("https://gemini.google.com/agent", { timeout: 30000 });

// Pre-deny browser notifications to prevent permission prompts from pausing automation
try {
  const { targetInfo } = await page.cdp("Target.getTargetInfo");
  await page.cdp("Browser.setPermission", {
    permission: { name: "notifications" },
    setting: "denied",
    origin: new URL(await page.url()).origin,
    browserContextId: targetInfo.browserContextId,
  });
} catch {}

await page.waitForFunction(
  () => document.querySelector('[role="textbox"]') !== null,
  undefined,
  { timeout: 20000 }
);

for (const job of JOBS) {
  const beforeCount = await page.evaluate(() => document.querySelectorAll("video").length);

  await page.setInputFiles('css:input[type="file"][multiple]', job.files);
  await page.waitForFunction(
    (n) =>
      document.querySelectorAll('button[aria-label*="移除"], button[aria-label*="Remove"]').length >= n,
    job.files.length,
    { timeout: 25000 }
  ).catch(() => {});

  await page.click('css:[role="textbox"]');
  await page.keyboard.paste(job.prompt);
  await page.waitForFunction(() => {
    return [...document.querySelectorAll("button")].some(
      (b) => /发送|提交|Send/i.test(b.getAttribute("aria-label") || "") && !b.disabled
    );
  }, undefined, { timeout: 20000 });

  await page.evaluate(() => {
    const btn = [...document.querySelectorAll("button")].find(
      (b) => /发送|提交|Send/i.test(b.getAttribute("aria-label") || "") && !b.disabled
    );
    if (btn) btn.click();
  });

  // Wait for the newly generated <video> element to appear
  await page.waitForFunction(
    (prev) => document.querySelectorAll("video").length > prev,
    beforeCount,
    { timeout: 150000 }
  );

  // Scroll latest video into view, hover to reveal overlay download button, then click
  const pos = await page.evaluate(() => {
    const vids = [...document.querySelectorAll("video")];
    const vid = vids[vids.length - 1];
    vid.scrollIntoView({ block: "center" });
    const btns = [...document.querySelectorAll('button[aria-label*="下载"], button[aria-label*="Download"]')];
    const btn = btns[btns.length - 1];
    const vr = vid.getBoundingClientRect();
    const br = btn.getBoundingClientRect();
    return {
      vcx: vr.left + vr.width / 2,
      vcy: vr.top + vr.height / 2,
      bcx: br.left + br.width / 2,
      bcy: br.top + br.height / 2,
    };
  });

  await page.mouse.move(pos.vcx, pos.vcy, { label: `hover ${job.name}` });
  const dlPromise = page.waitForEvent("download", { timeout: 45000 });
  await page.mouse.click(pos.bcx, pos.bcy, { label: `download ${job.name}` });
  const dl = await dlPromise;
  await dl.saveAs(job.out);
  const st = await fs.stat(job.out);
  console.log(`Saved ${job.name}: ${job.out} (${st.size} bytes)`);
}

await task.finish({ keep: [] });
