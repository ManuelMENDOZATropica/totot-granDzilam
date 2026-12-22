import type { Request, Response } from 'express';
import { z } from 'zod';
import { chatbotService } from '../services/chatbot.service';
import { logger } from '../utils/logger';

const messageSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(1000),
      }),
    )
    .max(10)
    .optional(),
  language: z.enum(['es', 'en', 'fr']).optional(),
});

export const chatWithAssistant = async (req: Request, res: Response) => {
  const parsed = messageSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    logger.warn('Chatbot input validation failed', { issues: parsed.error.issues.length });
    return res.status(400).json({
      ok: false,
      error: 'INVALID_INPUT',
      message: 'Envía un mensaje válido para continuar la conversación.',
    });
  }

  const { message, history, language } = parsed.data;

  try {
    const response = await chatbotService.chat({ message, history, language });
    return res.status(200).json({ ok: true, data: response });
  } catch (error) {
    logger.error('Chatbot request failed', {
      message: (error as Error)?.message ?? 'Unknown error',
    });

    return res.status(500).json({
      ok: false,
      error: 'CHATBOT_ERROR',
      message: 'No se pudo procesar tu mensaje. Intenta de nuevo más tarde.',
    });
  }
};
