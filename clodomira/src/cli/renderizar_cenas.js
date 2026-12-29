// Renderiza cada cena única do catálogo em uma imagem PNG.
import { chromium } from "playwright";
import { fileURLToPath } from "url";
import path from "path";
import { mkdir } from "fs/promises";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(__dirname, "../..");
const htmlUrl = "file://" + path.join(raiz, "web/cenas.html");

async function main() {
  const idRoteiro = process.argv[2] || "001-encontro";
  const saida = path.join(raiz, "saida", idRoteiro, "cenas");
  await mkdir(saida, { recursive: true });
  const browser = await chromium.launch({
    executablePath: "/opt/pw-browsers/chromium",
    args: ["--no-sandbox", "--disable-gpu"]
  });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on("pageerror", (e) => console.error("[pageerror]", e.message));
  await page.goto(htmlUrl);
  await page.waitForFunction(() => window.ready === true, { timeout: 20000 });
  await page.waitForTimeout(400);
  const nomes = await page.evaluate(() => window.cenas);
  for (const n of nomes) {
    await page.evaluate((x) => window.render(x), n);
    await page.waitForTimeout(220);
    const out = path.join(saida, `${n}.png`);
    await page.locator("canvas").screenshot({ path: out });
    console.log("ok", n);
  }
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
