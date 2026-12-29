// Renderiza o vídeo COMPLETO frame-by-frame: para cada fala do roteiro,
// faz setup do plano correspondente e renderiza N frames (duração x fps).
// Depois monta com ffmpeg: concat + legendas + narração.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(__dirname, "../..");

function sh(cmd) {
  return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}
function escDraw(s) {
  return String(s)
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\u2019")
    .replace(/:/g, "\\:")
    .replace(/%/g, "\\%")
    .replace(/,/g, "\\,");
}

const FPS = 20;
const FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";

async function main() {
  const idName = process.argv[2] || "001-encontro";
  const roteiro = JSON.parse(fs.readFileSync(path.join(raiz, "roteiros", `${idName}.json`), "utf8"));
  const manifesto = JSON.parse(fs.readFileSync(path.join(raiz, "saida", idName, "narracao.json"), "utf8"));
  const framesDir = path.join(raiz, "saida", idName, "frames");
  const partesDir = path.join(raiz, "saida", idName, "partes");
  const final = path.join(raiz, "saida", idName, "video.mp4");
  for (const d of [framesDir, partesDir]) {
    if (fs.existsSync(d)) fs.rmSync(d, { recursive: true, force: true });
    fs.mkdirSync(d, { recursive: true });
  }

  const browser = await chromium.launch({
    executablePath: "/opt/pw-browsers/chromium",
    args: ["--no-sandbox", "--disable-gpu"]
  });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on("pageerror", (e) => console.error("[pageerror]", e.message));
  await page.goto("file://" + path.join(raiz, "web/animar.html"));
  await page.waitForFunction(() => window.ready === true, { timeout: 20000 });

  // Para cada fala, renderiza frames
  const clipes = [];
  for (let i = 0; i < manifesto.falas.length; i++) {
    const f = manifesto.falas[i];
    const plano = roteiro.planos[i] || "clo_close";
    const dur = f.dur + (i < manifesto.falas.length - 1 ? manifesto.gap_entre_falas : 0.4);
    const nFrames = Math.ceil(dur * FPS);
    const prefix = path.join(framesDir, `p${String(i).padStart(2, "0")}`);

    const t0 = Date.now();
    await page.evaluate((n) => window.setupPlano(n), plano);
    await page.waitForTimeout(40);
    for (let k = 0; k < nFrames; k++) {
      const t = k / FPS;
      await page.evaluate(([t, d]) => window.renderFrame(t, d), [t, dur]);
      const frameFile = `${prefix}-${String(k).padStart(4, "0")}.png`;
      await page.locator("canvas").screenshot({ path: frameFile });
    }
    const dtRender = ((Date.now() - t0) / 1000).toFixed(1);

    // monta o clipe dessa fala (com legenda sincronizada)
    const palavras = f.palavras.map((p) => ({ p: p.p, ini: p.ini - f.ini, fim: p.fim - f.ini }));
    const BLOCO = 3;
    const subs = [];
    for (let k = 0; k < palavras.length; k += BLOCO) {
      const bloco = palavras.slice(k, k + BLOCO);
      const t0s = Math.max(0, bloco[0].ini - 0.08);
      const t1s = Math.min(dur, bloco[bloco.length - 1].fim + 0.25);
      subs.push({ t0: t0s, t1: t1s, texto: bloco.map((b) => b.p).join(" ") });
    }
    const vf = [];
    for (const s of subs) {
      vf.push(
        `drawtext=fontfile=${FONT}:text='${escDraw(s.texto)}':` +
        `fontcolor=white:fontsize=72:borderw=7:bordercolor=black:` +
        `shadowcolor=black@0.7:shadowx=4:shadowy=4:` +
        `x=(w-text_w)/2:y=h*0.74:` +
        `enable='between(t,${s.t0.toFixed(3)},${s.t1.toFixed(3)})'`
      );
    }
    const outClip = path.join(partesDir, `p${String(i).padStart(2, "0")}.mp4`);
    sh([
      `ffmpeg -nostdin -y -v error`,
      `-framerate ${FPS} -i "${prefix}-%04d.png"`,
      `-f lavfi -t ${dur.toFixed(3)} -i anullsrc=r=44100:cl=stereo`,
      `-vf "${vf.join(",")}"`,
      `-c:v libx264 -preset ultrafast -pix_fmt yuv420p -r ${FPS}`,
      `-g ${FPS} -keyint_min ${FPS}`,
      `-c:a aac -b:a 64k`,
      `"${outClip}"`
    ].join(" "));
    clipes.push(outClip);
    // libera espaço - apaga frames dessa fala
    for (let k = 0; k < nFrames; k++) {
      try { fs.unlinkSync(`${prefix}-${String(k).padStart(4, "0")}.png`); } catch (e) {}
    }
    process.stdout.write(
      `[${String(i + 1).padStart(2, "0")}/${manifesto.falas.length}] ${plano.padEnd(22)} ` +
      `${nFrames}f ${dur.toFixed(2)}s · render ${dtRender}s\n`
    );
  }
  await browser.close();

  // concat + narração
  process.stdout.write("\nconcatenando e adicionando narração...\n");
  const lista = path.join(partesDir, "lista.txt");
  fs.writeFileSync(lista, clipes.map((c) => `file '${c}'`).join("\n"));
  const narracao = path.join(raiz, "saida", idName, "narracao-completa.mp3");
  sh([
    `ffmpeg -nostdin -y -v error`,
    `-f concat -safe 0 -i "${lista}"`,
    `-i "${narracao}"`,
    `-map 0:v -map 1:a`,
    `-c:v copy -c:a aac -b:a 192k -shortest`,
    `-movflags +faststart "${final}"`
  ].join(" "));
  const dur = sh(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${final}"`).trim();
  const size = (fs.statSync(final).size / 1024 / 1024).toFixed(1);
  console.log(`\nok -> ${final}`);
  console.log(`duração: ${dur}s · tamanho: ${size} MB`);
}

main().catch((e) => { console.error(e); process.exit(1); });
