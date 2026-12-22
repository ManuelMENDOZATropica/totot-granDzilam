import { logger } from '../utils/logger';

const API = 'https://generativelanguage.googleapis.com/v1beta/models';

export interface MensajeGemini {
  role: 'user' | 'assistant';
  content: string;
}

export interface GeminiTextRequest {
  apiKey: string;
  model: string;
  system: string;
  messages: MensajeGemini[];
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxAttempts?: number;
}

const esReintentable = (status: number) => status === 408 || status === 429 || status >= 500;

/** Respuesta de texto de Gemini. Devuelve cadena vacía si el modelo no contestó nada. */
export const generarTexto = async ({
  apiKey,
  model,
  system,
  messages,
  fetchImpl = globalThis.fetch,
  timeoutMs = 20000,
  maxAttempts = 2,
}: GeminiTextRequest): Promise<string> => {
  // Gemini exige que la conversación empiece con el usuario; el widget manda primero el
  // saludo del asistente.
  const inicio = messages.findIndex((m) => m.role === 'user');
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: messages.slice(Math.max(inicio, 0)).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    generationConfig: { temperature: 0.3, maxOutputTokens: 800, thinkingConfig: { thinkingLevel: 'minimal' } },
  });

  for (let intento = 1; ; intento += 1) {
    let motivo: string;
    let reintentable = true;
    try {
      const res = await fetchImpl(`${API}/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) {
        const json = (await res.json()) as any;
        const candidato = json?.candidates?.[0];
        const texto = (candidato?.content?.parts ?? [])
          .filter((p: any) => typeof p?.text === 'string' && !p.thought)
          .map((p: any) => p.text)
          .join('')
          .trim();
        if (!texto) logger.warn('Gemini respondió sin texto', { motivo: candidato?.finishReason ?? json?.promptFeedback?.blockReason });
        return texto;
      }
      motivo = `Gemini respondió ${res.status}`;
      reintentable = esReintentable(res.status);
    } catch (error) {
      motivo = (error as Error)?.name === 'TimeoutError' ? 'Gemini tardó demasiado' : 'No se pudo contactar a Gemini';
    }
    if (!reintentable || intento >= maxAttempts) throw new Error(motivo);
    logger.warn('Se reintenta la petición a Gemini', { motivo, intento });
    await new Promise((resolve) => setTimeout(resolve, 400 * intento));
  }
};
