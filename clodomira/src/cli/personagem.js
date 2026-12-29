// Abre web/personagem.html em headless Chromium e captura frente/perfil/close
// Uso: node src/cli/personagem.js
import { chromium } from "playwright";
import { fileURLToPath } from "url";
import path from "path";
import { mkdir } from "fs/promises";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(__dirname, "../..");
const htmlUrl = "file://" + path.join(raiz, "web/personagem.html");
const saida = path.join(raiz, "previa");

async function main() {
  await mkdir(saida, { recursive: true });
  const browser = await chromium.launch({
    executablePath: "/opt/pw-browsers/chromium",
    args: ["--no-sandbox", "--disable-gpu"]
  });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on("console", (m) => console.log("[browser]", m.type(), m.text()));
  page.on("pageerror", (e) => console.error("[pageerror]", e.message));
  await page.goto(htmlUrl);
  await page.waitForFunction(() => window.ready === true, { timeout: 15000 });
  await page.waitForTimeout(400);

  for (const view of ["frente", "perfil", "close", "tres_quartos"]) {
    await page.evaluate((v) => window.render(v), view);
    await page.waitForTimeout(300);
    const file = path.join(saida, `clodomira-${view}.png`);
    await page.locator("canvas").screenshot({ path: file });
    console.log("ok ->", file);
  }
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
