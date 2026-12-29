// Voz única pra todo o vídeo: Jully (ElevenLabs), igual o estilo do Ademir.
// Toda a narração - narrador, Clodomira, coadjuvantes - sai nessa voz só.

const JULLY = {
  voiceId: "fa0eL3TSwFBHfxA9fVhN",
  modelo: "eleven_multilingual_v2",
  voice_settings: { stability: 0.55, similarity_boost: 0.85, style: 0.25, use_speaker_boost: true },
};

export const VOZES = new Proxy({}, { get: () => JULLY });

export function vozDe(_personagem) {
  return JULLY;
}
