// Monta o vídeo: para cada fala, pega a cena correspondente, cria um clipe
// e sobrepõe legenda sincronizada por palavra. Depois une tudo com narração.
//
// Uso: node src/cli/montar_video.js saida/001-encontro
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";
import { mkdir } from "fs/promises";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(__dirname, "../..");

function sh(cmd) {
  try { return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); }
  catch (e) { throw new Error("falha: " + cmd + "\n" + e.message); }
}

function esc(s) {
  return String(s)
    .replace(/\\/g, "\\\\\\\\")
    .replace(/:/g, "\\\\:")
    .replace(/'/g, "\u2019")
    .replace(/,/g, "\\\\,");
}

async function main() {
  const idRoteiro = process.argv[2] || "saida/001-encontro";
  const idName = idRoteiro.replace(/^saida\//, "").replace(/\/$/, "");
  const roteiro = JSON.parse(fs.readFileSync(path.join(raiz, "roteiros", `${idName}.json`), "utf8"));
  const manifesto = JSON.parse(fs.readFileSync(path.join(raiz, idRoteiro, "narracao.json"), "utf8"));
  const cenasDir = path.join(raiz, idRoteiro, "cenas");
  const partes = path.join(raiz, idRoteiro, "partes");
  const final = path.join(raiz, idRoteiro, "video.mp4");
  await mkdir(partes, { recursive: true });

  const FPS = 30;
  const FONT = "Poppins";

  // 1. para cada fala, gera um clipe de vídeo da duração da fala + gap, com imagem da cena e legenda sincronizada
  const clipes = [];
  for (let i = 0; i < manifesto.falas.length; i++) {
    const f = manifesto.falas[i];
    const cenaNome = roteiro.cenas[i] || "clodomira_close";
    const img = path.join(cenasDir, `${cenaNome}.png`);
    const dur = f.dur + (i < manifesto.falas.length - 1 ? manifesto.gap_entre_falas : 0);
    // legendas: agrupa palavras em blocos de 3, cada bloco visível do inicio da 1a ao fim da 3a
    const palavras = f.palavras.map((p) => ({
      p: p.p, ini: p.ini - f.ini, fim: p.fim - f.ini
    }));
    const BLOCO = 3;
    const subs = [];
    for (let k = 0; k < palavras.length; k += BLOCO) {
      const bloco = palavras.slice(k, k + BLOCO);
      const t0 = Math.max(0, bloco[0].ini - 0.1);
      const t1 = Math.min(dur, bloco[bloco.length - 1].fim + 0.3);
      const texto = bloco.map((b) => b.p).join(" ");
      subs.push({ t0, t1, texto });
    }

    // filtro ffmpeg: zoom lento + sobrepor legendas
    // zoompan ajuda a dar "vida" à imagem estática
    const vf = [];
    // escala para 1080x1920 preservando aspecto, com fundo preto
    vf.push(`scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920`);
    // leve zoom (ken burns)
    vf.push(`zoompan=z='min(zoom+0.0008,1.08)':d=${Math.ceil(dur * FPS)}:s=1080x1920:fps=${FPS}`);
    // legendas
    const drawTexts = subs.map((s) => {
      // destaca uma palavra-chave em amarelo? por simplicidade, texto branco com borda preta
      return `drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:` +
        `text='${esc(s.texto)}':` +
        `fontcolor=white:fontsize=68:` +
        `borderw=6:bordercolor=black:` +
        `shadowcolor=black:shadowx=3:shadowy=3:` +
        `x=(w-text_w)/2:y=h*0.72:` +
        `enable='between(t,${s.t0.toFixed(3)},${s.t1.toFixed(3)})'`;
    });
    vf.push(...drawTexts);

    const out = path.join(partes, `p${String(i).padStart(2, "0")}.mp4`);
    const cmd = [
      `ffmpeg -nostdin -y -v error`,
      `-loop 1 -t ${dur.toFixed(3)} -i "${img}"`,
      `-f lavfi -t ${dur.toFixed(3)} -i anullsrc=r=44100:cl=stereo`,
      `-vf "${vf.join(",")}"`,
      `-c:v libx264 -preset veryfast -pix_fmt yuv420p -r ${FPS}`,
      `-c:a aac -b:a 128k`,
      `"${out}"`
    ].join(" ");
    sh(cmd);
    clipes.push(out);
    process.stdout.write(`[${i + 1}/${manifesto.falas.length}] ${cenaNome} (${dur.toFixed(2)}s) ok\n`);
  }

  // 2. concatena todos os clipes
  const listaFile = path.join(partes, "lista.txt");
  fs.writeFileSync(listaFile, clipes.map((c) => `file '${c}'`).join("\n"));
  const videoSemAudio = path.join(partes, "video-sem-audio.mp4");
  sh(`ffmpeg -nostdin -y -v error -f concat -safe 0 -i "${listaFile}" -c copy "${videoSemAudio}"`);

  // 3. junta narração completa
  const narracao = path.join(raiz, idRoteiro, "narracao-completa.mp3");
  sh([
    `ffmpeg -nostdin -y -v error`,
    `-i "${videoSemAudio}"`,
    `-i "${narracao}"`,
    `-map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest`,
    `"${final}"`
  ].join(" "));
  console.log("\nok ->", final);
  const dur = sh(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${final}"`).trim();
  console.log("duração:", dur, "s");
}

main().catch((e) => { console.error(e); process.exit(1); });
