// Monta o vídeo: imagem estática por cena + legendas sincronizadas + narração.
// SEM zoompan (que causou o bug anterior). Encoda rápido.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";
import { mkdir } from "fs/promises";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(__dirname, "../..");

function sh(cmd) {
  return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function escDraw(s) {
  // escape para drawtext: backslashes, apostrofes, dois pontos, vírgulas, porcento
  return String(s)
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\u2019")
    .replace(/:/g, "\\:")
    .replace(/%/g, "\\%")
    .replace(/,/g, "\\,");
}

async function main() {
  const idRoteiro = process.argv[2] || "saida/001-encontro";
  const idName = idRoteiro.replace(/^saida\//, "").replace(/\/$/, "");
  const roteiro = JSON.parse(fs.readFileSync(path.join(raiz, "roteiros", `${idName}.json`), "utf8"));
  const manifesto = JSON.parse(fs.readFileSync(path.join(raiz, idRoteiro, "narracao.json"), "utf8"));
  const cenasDir = path.join(raiz, idRoteiro, "cenas");
  const partes = path.join(raiz, idRoteiro, "partes");
  const final = path.join(raiz, idRoteiro, "video.mp4");
  if (fs.existsSync(partes)) fs.rmSync(partes, { recursive: true, force: true });
  await mkdir(partes, { recursive: true });

  const FPS = 30;
  const FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";

  // 1. para cada fala, gera um clipe curto de imagem + legenda + silêncio
  const clipes = [];
  for (let i = 0; i < manifesto.falas.length; i++) {
    const f = manifesto.falas[i];
    const cenaNome = roteiro.cenas[i] || "clodomira_close";
    const img = path.join(cenasDir, `${cenaNome}.png`);
    const dur = f.dur + (i < manifesto.falas.length - 1 ? manifesto.gap_entre_falas : 0.4);

    // legendas por blocos de 3 palavras
    const palavras = f.palavras.map((p) => ({
      p: p.p, ini: p.ini - f.ini, fim: p.fim - f.ini
    }));
    const BLOCO = 3;
    const subs = [];
    for (let k = 0; k < palavras.length; k += BLOCO) {
      const bloco = palavras.slice(k, k + BLOCO);
      const t0 = Math.max(0, bloco[0].ini - 0.08);
      const t1 = Math.min(dur, bloco[bloco.length - 1].fim + 0.25);
      subs.push({ t0, t1, texto: bloco.map((b) => b.p).join(" ") });
    }

    const vf = [`scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920`];
    for (const s of subs) {
      vf.push(
        `drawtext=fontfile=${FONT}:` +
        `text='${escDraw(s.texto)}':` +
        `fontcolor=white:fontsize=72:` +
        `borderw=7:bordercolor=black:` +
        `shadowcolor=black@0.7:shadowx=4:shadowy=4:` +
        `x=(w-text_w)/2:y=h*0.72:` +
        `enable='between(t,${s.t0.toFixed(3)},${s.t1.toFixed(3)})'`
      );
    }

    const out = path.join(partes, `p${String(i).padStart(2, "0")}.mp4`);
    const cmd = [
      `ffmpeg -nostdin -y -v error`,
      `-loop 1 -framerate ${FPS} -t ${dur.toFixed(3)} -i "${img}"`,
      `-f lavfi -t ${dur.toFixed(3)} -i anullsrc=r=44100:cl=stereo`,
      `-vf "${vf.join(",")}"`,
      `-c:v libx264 -preset ultrafast -tune stillimage -pix_fmt yuv420p -r ${FPS}`,
      `-g ${FPS} -keyint_min ${FPS}`,
      `-c:a aac -b:a 64k`,
      `-movflags +faststart`,
      `"${out}"`
    ].join(" ");
    const t0 = Date.now();
    sh(cmd);
    const dt = ((Date.now() - t0) / 1000).toFixed(1);
    clipes.push(out);
    process.stdout.write(`[${String(i + 1).padStart(2, "0")}/${manifesto.falas.length}] ${cenaNome.padEnd(22)} ${dur.toFixed(2)}s (gerou em ${dt}s)\n`);
  }

  // 2. concat + narração num comando único (reencoda rápido)
  const listaFile = path.join(partes, "lista.txt");
  fs.writeFileSync(listaFile, clipes.map((c) => `file '${c}'`).join("\n"));

  process.stdout.write("\nconcatenando e adicionando narração...\n");
  const narracao = path.join(raiz, idRoteiro, "narracao-completa.mp3");
  sh([
    `ffmpeg -nostdin -y -v error`,
    `-f concat -safe 0 -i "${listaFile}"`,
    `-i "${narracao}"`,
    `-map 0:v -map 1:a`,
    `-c:v copy -c:a aac -b:a 192k -shortest`,
    `-movflags +faststart`,
    `"${final}"`
  ].join(" "));

  const dur = sh(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${final}"`).trim();
  const size = (fs.statSync(final).size / 1024 / 1024).toFixed(1);
  console.log(`\nok -> ${final}`);
  console.log(`duração: ${dur}s · tamanho: ${size} MB`);
}

main().catch((e) => { console.error(e); process.exit(1); });
