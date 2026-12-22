/**
 * Template: Parallel generate & lossless blob-download videos via Muse (muse.ai) in ego(lite).
 *
 * Usage (Windows PowerShell / Bash):
 *   ego-browser nodejs -e "await import('file:///path/to/ego_muse_batch.mjs')"
 */
const fs = await import("node:fs/promises");

// Configure parallel shot jobs here (1 standalone PNG/JPG reference image per shot)
const JOBS = [
  {
    name: "shot_01_example",
    image: "/abs/path/to/project/frames/shot_01.png",
    prompt:
      "Based strictly on the uploaded reference image, generate a 16:9 widescreen 8-second animated video preserving the exact art style, character appearance, and composition. Gentle cinematic camera push-in, subtle natural motion, no subtitles, no watermarks. Start generating immediately.",
    out: "/abs/path/to/project/clips/shot_01.mp4",
  },
  {
    name: "shot_02_example",
    image: "/abs/path/to/project/frames/shot_02.png",
    prompt:
      "Generate shot 2 in parallel (16:9 widescreen, 8 seconds): strictly preserve the uploaded watercolor illustration texture and composition, gentle breeze and soft sunlight motion, slow push-in, no subtitles, no watermarks. Start generating immediately.",
    out: "/abs/path/to/project/clips/shot_02.mp4",
  },
];

const spaces = await listTaskSpaces();
const museSpace = spaces.find(
  (s) => (s.name || "").includes("Muse") || (s.recentTabTitles || []).some((t) => t.includes("Muse"))
);
const task = museSpace
  ? await claimTaskSpace(museSpace.name || museSpace.id)
  : await createTaskSpace("MV-Muse-Batch");
const tabs = await task.tabs();
const page = tabs.find((t) => (t.url || "").includes("muse.ai"))?.page || tabs[0].page;

// Open a clean side-chat so main chat history remains uncluttered
await page.click('css:button[aria-label="新旁聊"], css:button[aria-label*="side"]');
await page.waitForFunction(
  () => document.querySelector('textarea') !== null,
  undefined,
  { timeout: 10000 }
);

// 1. Submit all jobs in parallel via native fileChooser (required for React upload state)
for (const job of JOBS) {
  const chooserPromise = page.waitForFileChooser({ timeout: 10000 });
  await page.click('css:button[aria-label="附加文件"], css:button[aria-label*="Attach"]');
  const chooser = await chooserPromise;
  await chooser.setFiles([job.image]);

  await page.waitForFunction(() => {
    return [...document.querySelectorAll("img")].some((im) => {
      const r = im.getBoundingClientRect();
      return r.top > 500 && r.width > 40 && im.complete && im.naturalWidth > 0;
    });
  }, undefined, { timeout: 20000 }).catch(() => {});

  await page.click("css:textarea");
  await page.keyboard.paste(job.prompt);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => {
    const ta = document.querySelector("textarea");
    return ta && ta.value.trim().length === 0;
  }, undefined, { timeout: 10000 }).catch(() => {});
  console.log(`Submitted ${job.name}`);
}

// 2. Wait for all generated video cards (with duration badge like 0:08) to appear
await page.waitForFunction(
  (expected) => {
    const log = document.querySelector('[role="log"]');
    if (!log) return false;
    const cards = [...log.querySelectorAll('button, [role="button"]')].filter((el) => {
      const txt = (el.innerText || "") + " " + (el.getAttribute("aria-label") || "");
      return /0:\d{2}/.test(txt) && el.querySelector("img, video");
    });
    return cards.length >= expected;
  },
  JOBS.length,
  { timeout: 300000 }
);

// 3. Open each card modal and fetch its same-origin blob:https://muse.ai/... video directly
// Note: Because parallel jobs may finish out of order, verify each MP4 frame after download.
for (let i = 0; i < JOBS.length; i++) {
  const job = JOBS[i];
  const pos = await page.evaluate((idx) => {
    const log = document.querySelector('[role="log"]');
    const cards = [...log.querySelectorAll('button, [role="button"]')].filter((el) => {
      const txt = (el.innerText || "") + " " + (el.getAttribute("aria-label") || "");
      return /0:\d{2}/.test(txt) && el.querySelector("img, video");
    });
    const el = cards[idx];
    el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  }, i);

  await page.mouse.click(pos.cx, pos.cy, { label: `open ${job.name}` });
  await page.waitForFunction(
    () => [...document.querySelectorAll("video")].some((v) => v.getBoundingClientRect().width > 300),
    undefined,
    { timeout: 15000 }
  );

  const b64 = await page.evaluate(async () => {
    const vids = [...document.querySelectorAll("video")].filter((v) => v.getBoundingClientRect().width > 300);
    const v = vids[vids.length - 1];
    const resp = await fetch(v.src || v.currentSrc, { credentials: "include" });
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    const buf = await resp.arrayBuffer();
    let bin = "";
    const bytes = new Uint8Array(buf);
    for (let k = 0; k < bytes.length; k += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(k, k + 0x8000));
    }
    return btoa(bin);
  });

  await fs.writeFile(job.out, Buffer.from(b64, "base64"));
  const st = await fs.stat(job.out);
  console.log(`Saved ${job.name}: ${job.out} (${st.size} bytes)`);
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => [...document.querySelectorAll("video")].every((v) => v.getBoundingClientRect().width <= 300),
    undefined,
    { timeout: 5000 }
  ).catch(() => {});
}

// Release space control without closing user's original tabs
await task.finish({ keep: [] });
