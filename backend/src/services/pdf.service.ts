import puppeteer, { type Browser } from "puppeteer";

// Starting Chromium costs far more than rendering a page, so one browser is
// shared and each PDF gets its own tab. The limit protects a small server, and
// an idle browser is closed because it holds a few hundred MB of memory.
const MAX_PARALLEL_RENDERS = Math.max(1, Number(process.env.PDF_MAX_PARALLEL) || 4);
const IDLE_CLOSE_MS = 60_000;

let browserPromise: Promise<Browser> | null = null;
let idleTimer: NodeJS.Timeout | undefined;
let active = 0;
const waiting: Array<() => void> = [];

const launch = () =>
  puppeteer.launch({
    headless: true,
    // Containers usually lack the kernel support Chromium's sandbox needs.
    // The pages rendered here are our own templates, never outside URLs.
    args:
      process.env.PUPPETEER_NO_SANDBOX === "true"
        ? ["--no-sandbox", "--disable-dev-shm-usage"]
        : []
  });

const getBrowser = async (): Promise<Browser> => {
  const current = browserPromise;
  if (current) {
    const browser = await current.catch(() => null);
    if (browser?.connected) return browser;
    // Crashed or failed to start: only the first caller replaces it.
    if (browserPromise === current) browserPromise = null;
  }
  browserPromise ??= launch();
  return browserPromise;
};

const acquireSlot = async () => {
  clearTimeout(idleTimer);
  if (active >= MAX_PARALLEL_RENDERS) {
    await new Promise<void>((resolve) => waiting.push(resolve));
    return; // the slot was handed over, so `active` is unchanged
  }
  active += 1;
};

const releaseSlot = () => {
  const next = waiting.shift();
  if (next) {
    next();
    return;
  }
  active -= 1;
  if (active === 0) {
    idleTimer = setTimeout(() => void closePdfBrowser().catch(() => undefined), IDLE_CLOSE_MS);
    idleTimer.unref();
  }
};

export const closePdfBrowser = async () => {
  clearTimeout(idleTimer);
  const current = browserPromise;
  browserPromise = null;
  if (current) await (await current).close().catch(() => undefined);
};

export const generatePdfFromHtml = async (
  html: string
): Promise<Buffer> => {
  await acquireSlot();

  try {
    const browser = await getBrowser();
    const page = await browser.newPage();

    try {
      await page.setContent(html, {
        waitUntil: "domcontentloaded"
      });

      await page.evaluate(async () => {
        const images = Array.from(document.images);

        await Promise.all(
          images.map((image) => {
            if (image.complete) {
              return Promise.resolve();
            }

            return new Promise<void>((resolve) => {
              image.addEventListener("load", () => resolve(), {
                once: true
              });

              image.addEventListener("error", () => resolve(), {
                once: true
              });
            });
          })
        );

        if (document.fonts) {
          await document.fonts.ready;
        }
      });

      const pdf = await page.pdf({
        format: "A4",
        printBackground: true,
        margin: {
          top: "0mm",
          right: "0mm",
          bottom: "0mm",
          left: "0mm"
        }
      });

      return Buffer.from(pdf);
    } finally {
      await page.close().catch(() => undefined);
    }
  } finally {
    releaseSlot();
  }
};
