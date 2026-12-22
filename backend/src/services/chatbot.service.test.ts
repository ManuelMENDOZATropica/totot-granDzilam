import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://localhost:5432/test';
process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret';
process.env.CORS_ORIGIN = process.env.CORS_ORIGIN ?? 'http://localhost:3000';

const responder = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

test('el chat manda la conversación a Gemini y devuelve su texto', async () => {
  const { createChatbotService } = await import('./chatbot.service');
  let enviado: any;
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    enviado = JSON.parse(String(init.body));
    return responder(200, { candidates: [{ content: { parts: [{ text: 'pensando', thought: true }, { text: ' Hola ' }] } }] });
  }) as unknown as typeof fetch;
  const { reply } = await createChatbotService({ apiKey: 'x', fetchImpl }).chat({
    message: '¿Hay agua?',
    history: [
      { role: 'assistant', content: 'Bienvenido' },
      { role: 'user', content: 'Hola' },
      { role: 'assistant', content: '¿En qué ayudo?' },
    ],
  });
  assert.equal(reply, 'Hola');
  assert.deepEqual(enviado.contents.map((c: any) => c.role), ['user', 'model', 'user']);
  assert.match(enviado.systemInstruction.parts[0].text, /Gran Dzilam/);
});

test('si Gemini falla el chat contesta un aviso y no truena', async () => {
  const { createChatbotService } = await import('./chatbot.service');
  let intentos = 0;
  const fetchImpl = (async () => {
    intentos += 1;
    return responder(503, {});
  }) as unknown as typeof fetch;
  const { reply } = await createChatbotService({ apiKey: 'x', fetchImpl }).chat({ message: 'Hola' });
  assert.match(reply, /error temporal/);
  assert.equal(intentos, 2);
});
