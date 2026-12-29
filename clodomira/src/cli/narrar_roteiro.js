// Gera o áudio de cada fala do roteiro usando a voz certa por personagem.
// Uso: node src/cli/narrar_roteiro.js roteiros/001-encontro.json
// Saída: saida/<id>/narracao/00.mp3, 01.mp3... + saida/<id>/narracao.json (manifesto com tempos)
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { narrar } from "../audio/narrador.js";
import { vozDe } from "../audio/vozes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(__dirname, "../..");

async function main() {
  const arq = process.argv[2];
  if (!arq) { console.error("uso: node src/cli/narrar_roteiro.js roteiros/XXX.json"); process.exit(1); }
  const roteiro = JSON.parse(fs.readFileSync(path.resolve(arq), "utf8"));
  const id = path.basename(arq, path.extname(arq));
  const base = path.join(raiz, "saida", id, "narracao");
  fs.mkdirSync(base, { recursive: true });

  const falas = [];
  let offset = 0; // tempo acumulado
  const GAP = 0.25; // pausa entre falas
  for (let i = 0; i < roteiro.narracao.length; i++) {
    const n = roteiro.narracao[i];
    const voz = vozDe(n.voz);
    const nome = String(i).padStart(2, "0");
    const dest = path.join(base, `${nome}.mp3`);
    console.log(`[${nome}] voz=${n.voz}  "${n.texto.slice(0, 50)}"`);
    const r = await narrar(n.texto, dest, voz);
    // tempos deslocados para o tempo global
    const palavras = r.palavras.map((p) => ({
      p: p.p, ini: +(p.ini + offset).toFixed(3), fim: +(p.fim + offset).toFixed(3)
    }));
    falas.push({
      idx: i, voz: n.voz, texto: n.texto, arq: path.relative(raiz, dest),
      ini: +offset.toFixed(3),
      fim: +(offset + r.dur).toFixed(3),
      dur: r.dur,
      palavras
    });
    offset += r.dur + GAP;
  }
  const manifesto = {
    titulo: roteiro.titulo,
    duracao: +offset.toFixed(3),
    gap_entre_falas: GAP,
    falas
  };
  const manifestoArq = path.join(raiz, "saida", id, "narracao.json");
  fs.writeFileSync(manifestoArq, JSON.stringify(manifesto, null, 2));
  console.log("\nok -> ", manifestoArq);
  console.log("duração total:", manifesto.duracao, "s");
}

main().catch((e) => { console.error(e); process.exit(1); });
