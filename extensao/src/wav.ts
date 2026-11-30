// Áudio para o Facebook: WAV mono. É o formato que, anexado, apareceu na conversa como mensagem de
// voz no teste de 30/11/2026 (colado, o Facebook ignora). Qualquer áudio da biblioteca é convertido.

export const TAXA_WAV = 24000;
export const LIMITE_WAV_SEG = 5 * 60;

export function codificarWav(amostras: Float32Array, taxa: number): ArrayBuffer {
  const n = amostras.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const texto = (pos: number, s: string) => [...s].forEach((c, i) => v.setUint8(pos + i, c.charCodeAt(0)));
  texto(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  texto(8, "WAVE");
  texto(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, taxa, true);
  v.setUint32(28, taxa * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  texto(36, "data");
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, amostras[i]));
    v.setInt16(44 + i * 2, Math.round(s * (s < 0 ? 0x8000 : 0x7fff)), true);
  }
  return buf;
}

// Decodifica o que o navegador souber (M4A, MP3, OGG, AAC) e devolve WAV mono
export async function paraWav(bytes: ArrayBuffer): Promise<ArrayBuffer> {
  const leitor = new OfflineAudioContext(1, 1, TAXA_WAV);
  const audio = await leitor.decodeAudioData(bytes.slice(0));
  if (audio.duration > LIMITE_WAV_SEG) throw new Error("longo");
  const saida = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * TAXA_WAV)), TAXA_WAV);
  const fonte = saida.createBufferSource();
  fonte.buffer = audio;
  fonte.connect(saida.destination);
  fonte.start();
  const pronto = await saida.startRendering();
  return codificarWav(pronto.getChannelData(0), TAXA_WAV);
}
