// Vozes fixas por personagem. A Clodomira sempre usa a Jully (ElevenLabs).
// Outros personagens: vozes brasileiras do catálogo pré-criado da ElevenLabs.
//
// Pra adicionar um personagem novo, basta registrar aqui.

export const VOZES = {
  // narrador do vídeo (voz masculina seca brasileira, estilo cronista)
  narrador: {
    voiceId: "pVnrL6sighQX7hVz89cp",   // Rodrigo Braga BR
    modelo: "eleven_multilingual_v2",
    voice_settings: { stability: 0.6, similarity_boost: 0.8, style: 0.15 }
  },

  // protagonista - VOZ FIXA
  clodomira: {
    voiceId: "fa0eL3TSwFBHfxA9fVhN",   // Jully (do usuário)
    modelo: "eleven_multilingual_v2",
    voice_settings: { stability: 0.45, similarity_boost: 0.85, style: 0.3 }
  },

  // coadjuvantes masculinos
  moco: {
    voiceId: "ErXwobaYiN019PkySvjV",   // Antoni (jovem)
    modelo: "eleven_multilingual_v2",
    voice_settings: { stability: 0.5, similarity_boost: 0.8 }
  },
  vizinho: {
    voiceId: "pVnrL6sighQX7hVz89cp",
    modelo: "eleven_multilingual_v2",
    voice_settings: { stability: 0.55, similarity_boost: 0.8 }
  },

  // coadjuvantes femininas
  tia: {
    voiceId: "oWAxZDx7w5VEj9dCyTzz",   // Grace (madura)
    modelo: "eleven_multilingual_v2",
    voice_settings: { stability: 0.55, similarity_boost: 0.8 }
  },
  amiga: {
    voiceId: "jsCqWAovK2LkecY7zXl4",   // Freya
    modelo: "eleven_multilingual_v2",
    voice_settings: { stability: 0.5, similarity_boost: 0.8 }
  },
};

export function vozDe(personagem) {
  const v = VOZES[personagem];
  if (!v) throw new Error(`voz não registrada para "${personagem}" em src/audio/vozes.js`);
  return v;
}
