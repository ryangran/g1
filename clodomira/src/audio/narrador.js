// Narração ElevenLabs com word timestamps para sincronizar legendas.
// Uso: import { narrar } from "./narrador.js"
//   const { audioPath, palavras, dur } = await narrar("texto aqui", "cenas/001.mp3");
//   palavras = [{ p: "oi", ini: 0.12, fim: 0.34 }, ...]
//
// A chave fica em CLODOMIRA_ELEVEN_KEY (env) ou em .env na raiz do projeto.
// A voice ID padrão é a Jully (fa0eL3TSwFBHfxA9fVhN).
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(__dirname, "../..");

const VOICE_JULLY = "fa0eL3TSwFBHfxA9fVhN";

function carregaChave() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY;
  if (process.env.CLODOMIRA_ELEVEN_KEY) return process.env.CLODOMIRA_ELEVEN_KEY;
  const envPath = path.join(raiz, ".env");
  if (fs.existsSync(envPath)) {
    const txt = fs.readFileSync(envPath, "utf8");
    const m = txt.match(/ELEVENLABS_API_KEY\s*=\s*(\S+)/) || txt.match(/CLODOMIRA_ELEVEN_KEY\s*=\s*(\S+)/);
    if (m) return m[1];
  }
  throw new Error(
    "Chave do ElevenLabs não encontrada. Defina ELEVENLABS_API_KEY no env ou crie clodomira/.env com ELEVENLABS_API_KEY=sk_..."
  );
}

/**
 * Chama o endpoint with-timestamps: devolve um JSON com o áudio em base64 e
 * o alinhamento de cada caractere. Soma os caracteres em palavras.
 *
 * Doc: https://elevenlabs.io/docs/api-reference/text-to-speech-with-timestamps
 */
export async function narrar(texto, destino, opcoes = {}) {
  const voiceId = opcoes.voiceId || VOICE_JULLY;
  const modelo = opcoes.modelo || "eleven_multilingual_v2";
  const chave = carregaChave();

  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`;
  const body = {
    text: texto,
    model_id: modelo,
    voice_settings: {
      stability: 0.45,
      similarity_boost: 0.85,
      style: 0.25,
      use_speaker_boost: true,
      ...opcoes.voice_settings,
    },
  };

  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": chave,
      "accept": "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const errTxt = await resp.text();
    throw new Error(`ElevenLabs ${resp.status}: ${errTxt.slice(0, 400)}`);
  }
  const j = await resp.json();

  // o áudio vem em j.audio_base64
  const audio = Buffer.from(j.audio_base64, "base64");
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, audio);

  // alignment: { characters, character_start_times_seconds, character_end_times_seconds }
  const a = j.alignment || j.normalized_alignment || {};
  const chars = a.characters || [];
  const starts = a.character_start_times_seconds || [];
  const ends = a.character_end_times_seconds || [];

  // agrupa caracteres em palavras (separados por espaço/pontuação)
  const palavras = [];
  let buf = "", ini = null, fim = null;
  function flush() {
    const texto = buf.trim();
    if (texto) palavras.push({ p: texto, ini: +ini.toFixed(3), fim: +fim.toFixed(3) });
    buf = ""; ini = null; fim = null;
  }
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const ehEspaco = /\s/.test(c);
    if (ehEspaco) {
      flush();
    } else {
      if (ini === null) ini = starts[i];
      fim = ends[i];
      buf += c;
    }
  }
  flush();

  const dur = ends.length ? ends[ends.length - 1] : 0;
  return { audioPath: destino, palavras, dur: +dur.toFixed(3), raw: j };
}

// CLI: node src/audio/narrador.js "texto" saida.mp3
if (import.meta.url === `file://${process.argv[1]}`) {
  const texto = process.argv[2] || "A Clodomira saiu de casa e descobriu que o elevador tava quebrado.";
  const saida = process.argv[3] || path.join(raiz, "saida/narracao-teste.mp3");
  narrar(texto, saida)
    .then((r) => {
      console.log("ok ->", r.audioPath);
      console.log("dur:", r.dur, "s · palavras:", r.palavras.length);
      console.log(r.palavras.slice(0, 10));
      fs.writeFileSync(saida.replace(/\.mp3$/, ".json"), JSON.stringify(r.palavras, null, 2));
    })
    .catch((e) => { console.error(e); process.exit(1); });
}
