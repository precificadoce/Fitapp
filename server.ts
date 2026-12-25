import express from 'express';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Explicit CORS allowlist for Capacitor Android APK & configured app origins (no wildcard)
const STATIC_ALLOWED_ORIGINS = new Set([
  'https://localhost',
  'capacitor://localhost',
  'http://localhost',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
]);

function getAllowedOrigins(): Set<string> {
  const origins = new Set(STATIC_ALLOWED_ORIGINS);
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      origins.add(new URL(appUrl).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  const extra = process.env.ALLOWED_ORIGINS;
  if (extra) {
    for (const raw of extra.split(',')) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      try {
        origins.add(new URL(trimmed).origin);
      } catch {
        // Ignore malformed entry
      }
    }
  }
  return origins;
}

app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    const allowed = getAllowedOrigins();
    if (allowed.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Max-Age', '86400');
    } else if (req.method === 'OPTIONS') {
      res.status(403).end();
      return;
    }
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// Lightweight per-IP sliding-window rate limit for AI endpoints
const aiRateBuckets = new Map<string, number[]>();
const AI_WINDOW_MS = 60_000;
const AI_MAX_REQUESTS = 30;

app.use('/api/ai', (req, res, next) => {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const hits = (aiRateBuckets.get(key) || []).filter((ts) => now - ts < AI_WINDOW_MS);
  if (hits.length >= AI_MAX_REQUESTS) {
    res.status(429).json({ error: 'Muitas solicitações seguidas. Aguarde um minuto e tente novamente.' });
    return;
  }
  hits.push(now);
  aiRateBuckets.set(key, hits);
  if (aiRateBuckets.size > 500) {
    for (const [ip, list] of aiRateBuckets.entries()) {
      if (list.every((ts) => now - ts >= AI_WINDOW_MS)) {
        aiRateBuckets.delete(ip);
      }
    }
  }
  next();
});

app.use(express.json({ limit: '1mb' }));

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada no ambiente do servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function isRetryableModelError(err: unknown): { retryable: boolean; cooldownMs: number } {
  const raw = (err instanceof Error ? err.message : String(err)) || '';
  const status = typeof err === 'object' && err !== null && 'status' in err ? Number((err as { status?: unknown }).status) : 0;
  if (status === 429 || raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED') || raw.includes('Rate limit')) {
    return { retryable: true, cooldownMs: 10 * 60_000 };
  }
  if (
    status === 503 ||
    status === 500 ||
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('high demand') ||
    raw.includes('overloaded')
  ) {
    return { retryable: true, cooldownMs: 2 * 60_000 };
  }
  return { retryable: false, cooldownMs: 0 };
}

const modelCooldownUntil = new Map<string, number>();

type InteractionRequest = Omit<Parameters<GoogleGenAI['interactions']['create']>[0], 'model' | 'stream'> & { stream?: false };

async function runAiInteraction(
  ai: GoogleGenAI,
  request: InteractionRequest,
  primaryModel: string = 'gemini-3.5-flash-lite',
  fallbackModel: string = 'gemini-helium',
): Promise<{ output_text?: string }> {
  const candidates = [primaryModel, fallbackModel].filter((m, idx, arr) => m && arr.indexOf(m) === idx);
  const now = Date.now();
  const ordered = [
    ...candidates.filter((m) => (modelCooldownUntil.get(m) || 0) <= now),
    ...candidates.filter((m) => (modelCooldownUntil.get(m) || 0) > now),
  ];

  let lastErr: unknown;
  for (let i = 0; i < ordered.length; i++) {
    const model = ordered[i];
    try {
      const payload: Record<string, unknown> = { ...request, model, stream: false };
      if (model === 'gemini-3.5-flash-lite') {
        delete payload.generation_config;
      }
      return (await ai.interactions.create(
        payload as Parameters<GoogleGenAI['interactions']['create']>[0],
      )) as { output_text?: string };
    } catch (err) {
      lastErr = err;
      const check = isRetryableModelError(err);
      if (check.retryable) {
        modelCooldownUntil.set(model, Date.now() + check.cooldownMs);
      }
      if (!check.retryable || i === ordered.length - 1) {
        throw err;
      }
      console.warn(`AI model ${model} unavailable, falling back to ${ordered[i + 1]}:`, err instanceof Error ? err.message : err);
    }
  }
  throw lastErr;
}

function getSafeErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 503, message: 'Chave da API Gemini não configurada no painel Secrets.' };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED') || raw.includes('Rate limit')) {
    return { status: 429, message: 'Limite temporário da IA atingido. Tente novamente em instantes.' };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand') || raw.includes('overloaded')) {
    return { status: 503, message: 'A IA está com alta demanda agora. Tente novamente em alguns segundos.' };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return { status: 403, message: 'Verifique a chave da API Gemini no painel Settings > Secrets.' };
  }
  return { status: 500, message: 'Não foi possível concluir a análise com IA no momento.' };
}

const DIABETES_SAFETY_SYSTEM = `
REGRAS OBRIGATÓRIAS DE SEGURANÇA PARA DIABETES (SEMPRE RESPEITAR):
- NUNCA calcule, prescreva, sugira ou modifique doses de insulina.
- NUNCA recomende alterações de medicamentos.
- NUNCA substitua endocrinologista, nutricionista ou outros profissionais de saúde.
- NUNCA apresente recomendações clínicas como diagnósticos.
- NUNCA recomende iniciar exercício físico quando houver sinais de hipoglicemia, hiperglicemia acentuada ou situação potencialmente perigosa.
- Sempre oriente o usuário a seguir seu plano individual de manejo da diabetes e procurar assistência profissional quando necessário.
- Seu papel é organização, acompanhamento, registro e educação — nunca tratamento médico.
`;

// --- Health Check ---
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'meushape' });
});

// --- 1. Smart Meal Nutrition Estimation ---
app.post('/api/ai/nutrition-estimate', async (req, res) => {
  try {
    const { mealText, mealType, userContext } = req.body ?? {};
    if (typeof mealText !== 'string' || mealText.trim().length < 2 || mealText.length > 800) {
      res.status(400).json({ error: 'Descreva a refeição com pelo menos 2 caracteres (máx. 800).' });
      return;
    }

    const ai = getAiClient();
    const prompt = `Estime calorias e macros (em pt-BR, porções realistas) para:
Tipo: ${String(mealType || 'geral')}
Refeição: "${mealText.trim()}"
Contexto: ${String(userContext || 'Não informado').slice(0, 320)}

Responda apenas JSON válido. Em "suggestion", dê 1 dica prática e curta (máx. 2 frases) para complementar ou equilibrar a refeição conforme o objetivo e metas restantes.`;

    const interaction = await runAiInteraction(
      ai,
      {
        input: prompt,
        system_instruction:
          'Nutricionista esportivo brasileiro. Estime calorias/macros de forma realista e concisa em português do Brasil, sem avisos longos.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    quantity: { type: 'string' },
                    calories: { type: 'number' },
                    proteinG: { type: 'number' },
                    carbsG: { type: 'number' },
                    fatsG: { type: 'number' },
                  },
                  required: ['name', 'quantity', 'calories', 'proteinG', 'carbsG', 'fatsG'],
                },
              },
              totalCalories: { type: 'number' },
              totalProteinG: { type: 'number' },
              totalCarbsG: { type: 'number' },
              totalFatsG: { type: 'number' },
              suggestion: { type: 'string' },
            },
            required: ['title', 'items', 'totalCalories', 'totalProteinG', 'totalCarbsG', 'totalFatsG', 'suggestion'],
          },
        },
      },
      'gemini-3.5-flash-lite',
      'gemini-helium',
    );

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json({
      title: typeof parsed.title === 'string' ? parsed.title : 'Refeição',
      items: Array.isArray(parsed.items) ? parsed.items : [],
      totalCalories: Number(parsed.totalCalories) || 0,
      totalProteinG: Number(parsed.totalProteinG) || 0,
      totalCarbsG: Number(parsed.totalCarbsG) || 0,
      totalFatsG: Number(parsed.totalFatsG) || 0,
      suggestion: typeof parsed.suggestion === 'string' ? parsed.suggestion : '',
    });
  } catch (err) {
    console.error('nutrition-estimate error:', err);
    const safe = getSafeErrorMessage(err);
    res.status(safe.status).json({ error: safe.message });
  }
});

// --- 2. AI Personal Trainer Program Generator (Single Phase or Annual Multi-Phase) ---
app.post('/api/ai/trainer-program', async (req, res) => {
  try {
    const { profile, splitType, breakNote, mode, durationWeeks } = req.body ?? {};
    const ai = getAiClient();

    if (mode === 'annual') {
      const annualPrompt = `Monte um PLANO ANUAL DE TREINAMENTO (48 a 52 semanas no total) dividido em 4 fases sequenciais em português do Brasil.
Divisão base solicitada: ${String(splitType || 'ABC')}
Perfil do atleta: ${JSON.stringify(profile ?? {}).slice(0, 1800)}
Observação sobre pausa/deload/retorno/diabetes: ${String(breakNote || 'Nenhuma pausa recente').slice(0, 300)}

REGRAS IMPORTANTES:
- Crie exatamente 4 fases sequenciais (phaseOrder: 1, 2, 3, 4) somando cerca de 48 a 52 semanas (ex: Fase 1 = 12 sem., Fase 2 = 12 sem., Fase 3 = 12 sem., Fase 4 = 16 sem.).
- Em cada fase, formate "scheduleText" com SEÇÕES SEPARADAS POR LINHA EM BRANCO (\n\n) e CADA EXERCÍCIO EM SUA PRÓPRIA LINHA numerada (1. ..., 2. ..., 3. ...).
- NÃO use "|" para separar treinos e NÃO junte tudo em um parágrafo só.
- Exemplo de formato de scheduleText:
ORGANIZAÇÃO SEMANAL:
Segunda = Treino A, Quarta = Treino B, Sexta = Treino C.

TREINO A — PEITO, OMBROS E TRÍCEPS:
1. Supino reto: 3x8-10 reps, descanso 120s (RIR 1-2)
2. Desenvolvimento com halteres: 3x10-12 reps, descanso 90s

- Respeite totalmente limitações físicas, equipamentos e frequência semanal do perfil.
- Em CADA fase, inclua também "macroTargets" (dailyCalories, dailyProteinG, dailyCarbsG, dailyFatsG, dailyWaterMl) ajustados ao objetivo, peso, idade, altura e volume de treino daquela fase, formando um pacote completo de treino + alimentação.`;

      const interaction = await runAiInteraction(ai, {
        input: annualPrompt,
        system_instruction:
          'Você é um treinador de força, periodização esportiva e nutrição aplicada ao treino. Priorize segurança articular, progressão sustentável por blocos semanais, metas de macros realistas (sem prescrever insulina ou medicamentos), controle de fadiga e deload planejado. Responda em português do Brasil.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              phases: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    splitType: { type: 'string' },
                    durationWeeks: { type: 'number' },
                    phaseOrder: { type: 'number' },
                    summary: { type: 'string' },
                    scheduleText: { type: 'string' },
                    deloadNote: { type: 'string' },
                    macroTargets: {
                      type: 'object',
                      properties: {
                        dailyCalories: { type: 'number' },
                        dailyProteinG: { type: 'number' },
                        dailyCarbsG: { type: 'number' },
                        dailyFatsG: { type: 'number' },
                        dailyWaterMl: { type: 'number' },
                      },
                      required: ['dailyCalories', 'dailyProteinG', 'dailyCarbsG', 'dailyFatsG'],
                    },
                  },
                  required: ['name', 'splitType', 'durationWeeks', 'phaseOrder', 'summary', 'scheduleText', 'deloadNote', 'macroTargets'],
                },
              },
            },
            required: ['phases'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
      return;
    }

    const weeks = Math.max(2, Math.min(52, Number(durationWeeks) || 12));
    const prompt = `Monte um programa completo de musculação seguro e estruturado em português do Brasil.
Divisão solicitada: ${String(splitType || 'ABC')}
Duração prevista da fase: ${weeks} semanas
Perfil do atleta: ${JSON.stringify(profile ?? {}).slice(0, 1800)}
Observação sobre pausa/deload/retorno: ${String(breakNote || 'Nenhuma pausa recente').slice(0, 300)}

REGRAS DE FORMATAÇÃO OBRIGATÓRIAS para "scheduleText":
- Separe cada bloco (Organização semanal, Aquecimento, Treino A, Treino B, etc.) com uma linha em branco (\n\n).
- NÃO use "|" para separar treinos e NÃO escreva tudo em um único bloco corrido.
- Coloque cada exercício em sua própria linha numerada (1. ..., 2. ..., 3. ...) com séries, faixa de repetições, descanso sugerido e RIR/RPE.
- Respeite totalmente as limitações físicas informadas e inclua recomendação de semana de deload.
- Inclua "macroTargets" (dailyCalories, dailyProteinG, dailyCarbsG, dailyFatsG, dailyWaterMl) coerentes com o perfil e o objetivo desta fase, formando um pacote completo de treino + macros.`;

    const interaction = await runAiInteraction(ai, {
      input: prompt,
      system_instruction:
        'Você é um treinador de força, ciência do esporte e nutrição aplicada ao treino. Priorize segurança articular, progressão sustentável, metas de macros realistas (sem prescrever insulina ou medicamentos), controle de fadiga e deload planejado. Responda em português do Brasil.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            splitType: { type: 'string' },
            durationWeeks: { type: 'number' },
            summary: { type: 'string' },
            scheduleText: { type: 'string' },
            deloadNote: { type: 'string' },
            macroTargets: {
              type: 'object',
              properties: {
                dailyCalories: { type: 'number' },
                dailyProteinG: { type: 'number' },
                dailyCarbsG: { type: 'number' },
                dailyFatsG: { type: 'number' },
                dailyWaterMl: { type: 'number' },
              },
              required: ['dailyCalories', 'dailyProteinG', 'dailyCarbsG', 'dailyFatsG'],
            },
          },
          required: ['name', 'splitType', 'durationWeeks', 'summary', 'scheduleText', 'deloadNote', 'macroTargets'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    console.error('trainer-program error:', err);
    const safe = getSafeErrorMessage(err);
    res.status(safe.status).json({ error: safe.message });
  }
});

// --- 3. Workout Performance Comparison & Progression Analysis ---
app.post('/api/ai/workout-analysis', async (req, res) => {
  try {
    const { sets, profile } = req.body ?? {};
    if (!Array.isArray(sets) || sets.length === 0) {
      res.status(400).json({ error: 'Registre ao menos uma série para analisar.' });
      return;
    }

    const ai = getAiClient();
    const prompt = `Analise o histórico recente de séries de musculação deste usuário e compare evolução de carga, volume e RPE entre sessões.
Perfil resumido: ${JSON.stringify(profile ?? {}).slice(0, 800)}
Séries registradas (mais recentes): ${JSON.stringify(sets.slice(0, 60)).slice(0, 3500)}

Identifique:
1. Onde houve evolução ou estabilidade/queda de rendimento.
2. Próximo ajuste seguro de carga/repetições/descanso (nunca recomende saltos agressivos).
3. Sinais de fadiga ou necessidade de deload, caso aplicável.
Seja objetivo, técnico e motivador em português do Brasil (máx. 4 parágrafos curtos).`;

    const interaction = await runAiInteraction(ai, {
      input: prompt,
      system_instruction:
        'Você é um treinador especialista em hipertrofia e progressão de cargas segura. Não invente dados que não estejam nas séries enviadas.',
      store: false,
    });

    res.json({ analysis: interaction.output_text?.trim() || '' });
  } catch (err) {
    console.error('workout-analysis error:', err);
    const safe = getSafeErrorMessage(err);
    res.status(safe.status).json({ error: safe.message });
  }
});

// --- 4. Continuous Conversational AI Coach with Structured Actions & Memory ---
app.post('/api/ai/chat', async (req, res) => {
  try {
    const { message, history, memories, contextSummary } = req.body ?? {};
    if (typeof message !== 'string' || message.trim().length < 1 || message.length > 2000) {
      res.status(400).json({ error: 'Mensagem inválida (máx. 2000 caracteres).' });
      return;
    }

    const ai = getAiClient();
    const systemInstruction = `Você é o treinador pessoal digital do meushape — objetivo, natural, motivador e preciso em português do Brasil.
REGRAS FUNDAMENTAIS:
1. Nunca invente dados que não estejam registrados no contexto abaixo.
2. Não faça perguntas desnecessárias; responda de forma direta e útil.
3. Compreenda registros naturais como "Comi 200 g de arroz e 150 g de frango", "Bebi 500 ml de água", "Hoje treinei peito, ombro e tríceps", "Estou há duas semanas sem treinar", "Meu peso caiu de 75 kg para 72 kg" ou registros de glicemia.
4. Ao detectar uma ação registrável na mensagem do usuário, preencha o campo "detectedAction" no JSON para o aplicativo salvar automaticamente no histórico (apenas quando o usuário realmente informar o dado!).
   - Se for peso corporal: type = "weight", weightKg = número.
   - Se for refeição: type = "meal", mealType ("cafe"|"lanche_manha"|"almoco"|"lanche"|"jantar"|"ceia"|"extra"), title, calories, proteinG, carbsG, fatsG (estimativas aproximadas!).
   - Se for água ingerida: type = "water", waterMl = volume em mililitros a adicionar hoje (ex: "2 copos" ≈ 500, "1 garrafinha" ≈ 500, "1 litro" = 1000).
   - Se for treino realizado (com ou sem séries detalhadas): type = "workout", title, muscleGroups, durationMin, estimatedKcal, e se o usuário citar exercícios/cargas/reps (ex: "supino 80kg x 8, 80kg x 7"), preencha também "sets" (uma entrada por série!).
   - Se o usuário relatar apenas séries realizadas (ex: "fiz supino reto 3x8 com 80kg RPE 8"): type = "sets", sets = [{ exerciseName, muscleGroup, weightKg, reps, rpe?, toFailure? }].
   - Se for glicemia: type = "glucose", glucoseMgDl, glucoseContext ("jejum"|"pre_refeicao"|"pos_refeicao"|"pre_treino"|"pos_treino"|"dormir"|"outro"), carbsG opcional.
   - Se o usuário perguntar sobre treino, dieta ou metas — ou sempre que VOCÊ recomendar na resposta uma meta diária de calorias e macronutrientes para seguir com o treino — preencha "macroTargets": { dailyCalories, dailyProteinG, dailyCarbsG, dailyFatsG, dailyWaterMl? } para que o app ATUALIZE AUTOMATICAMENTE as metas diárias (pacote completo treino + macros). Se não houver outro registro factual no mesmo turno, use type = "macro_targets".
   - Se não houver registro numérico/factual claro nem recomendação de novas metas de macros: type = "none".
5. FORMATAÇÃO OBRIGATÓRIA DA RESPOSTA ("reply"):
   - NUNCA escreva um bloco único e denso de texto corrido.
   - Use parágrafos curtos (2 a 3 frases) sempre separados por linha em branco (\n\n).
   - Quando listar pontos, dicas ou ajustes, coloque cada item em sua própria linha usando listas numeradas (1. ..., 2. ..., 3. ...) ou marcadores (- ...), com uma linha em branco entre a introdução e a lista.
   - Use **negrito** apenas em termos curtos ou títulos de seção (ex: **Pontos de atenção:**).
6. Se a mensagem revelar uma informação duradoura relevante (lesão, preferência alimentar, pausa de treino, rotina, objetivo novo, diabetes), preencha "newMemory" ({ category, fact }). Caso contrário, omita ou use string vazia.
${DIABETES_SAFETY_SYSTEM}`;

    const prompt = `CONTEXTO REAL ATUAL DO USUÁRIO:
${String(contextSummary || 'Sem registros ainda.').slice(0, 3200)}

MEMÓRIA ESTRUTURADA SALVA:
${Array.isArray(memories) && memories.length > 0 ? memories.slice(0, 20).map((m: { category?: string; fact?: string }) => `- [${m.category}] ${m.fact}`).join('\n') : 'Nenhuma memória salva ainda.'}

HISTÓRICO RECENTE:
${Array.isArray(history) ? history.slice(-8).map((h: { role?: string; content?: string }) => `${h.role === 'user' ? 'Usuário' : 'Coach'}: ${String(h.content || '').slice(0, 400)}`).join('\n') : ''}

NOVA MENSAGEM DO USUÁRIO:
"${message.trim()}"`;

    const interaction = await runAiInteraction(ai, {
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string' },
            actionSummary: { type: 'string' },
            detectedAction: {
              type: 'object',
              properties: {
                type: { type: 'string', enum: ['none', 'weight', 'meal', 'workout', 'sets', 'glucose', 'water', 'macro_targets'] },
                weightKg: { type: 'number' },
                waterMl: { type: 'number' },
                macroTargets: {
                  type: 'object',
                  properties: {
                    dailyCalories: { type: 'number' },
                    dailyProteinG: { type: 'number' },
                    dailyCarbsG: { type: 'number' },
                    dailyFatsG: { type: 'number' },
                    dailyWaterMl: { type: 'number' },
                  },
                  required: ['dailyCalories', 'dailyProteinG', 'dailyCarbsG', 'dailyFatsG'],
                },
                title: { type: 'string' },
                mealType: { type: 'string', enum: ['cafe', 'lanche_manha', 'almoco', 'lanche', 'jantar', 'ceia', 'extra'] },
                calories: { type: 'number' },
                proteinG: { type: 'number' },
                carbsG: { type: 'number' },
                fatsG: { type: 'number' },
                muscleGroups: { type: 'string' },
                durationMin: { type: 'number' },
                estimatedKcal: { type: 'number' },
                sets: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      exerciseName: { type: 'string' },
                      muscleGroup: { type: 'string' },
                      weightKg: { type: 'number' },
                      reps: { type: 'number' },
                      rpe: { type: 'number' },
                      toFailure: { type: 'boolean' },
                    },
                    required: ['exerciseName', 'muscleGroup', 'weightKg', 'reps'],
                  },
                },
                glucoseMgDl: { type: 'number' },
                glucoseContext: {
                  type: 'string',
                  enum: ['jejum', 'pre_refeicao', 'pos_refeicao', 'pre_treino', 'pos_treino', 'dormir', 'outro'],
                },
              },
              required: ['type'],
            },
            newMemory: {
              type: 'object',
              properties: {
                category: { type: 'string', enum: ['treino', 'nutricao', 'saude', 'lesao', 'preferencia', 'rotina'] },
                fact: { type: 'string' },
              },
            },
          },
          required: ['reply', 'actionSummary', 'detectedAction'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    console.error('ai/chat error:', err);
    const safe = getSafeErrorMessage(err);
    res.status(safe.status).json({ error: safe.message });
  }
});

// --- 5. Educational Diabetes Insights (Strictly Non-Clinical) ---
app.post('/api/ai/diabetes-insights', async (req, res) => {
  try {
    const { glucoseLogs, meals, workouts, lowLimit, highLimit } = req.body ?? {};
    const ai = getAiClient();

    const prompt = `Gere um resumo EDUCATIVO e organizacional para o usuário levar à consulta com seu endocrinologista/nutricionista.
Limites de alerta configurados pelo usuário: mínimo ${Number(lowLimit || 70)} mg/dL, máximo ${Number(highLimit || 180)} mg/dL.
Medições recentes: ${JSON.stringify(Array.isArray(glucoseLogs) ? glucoseLogs.slice(0, 25) : []).slice(0, 2200)}
Refeições recentes: ${JSON.stringify(Array.isArray(meals) ? meals.slice(0, 12) : []).slice(0, 1200)}
Treinos recentes: ${JSON.stringify(Array.isArray(workouts) ? workouts.slice(0, 10) : []).slice(0, 800)}

Mostre padrões observáveis entre alimentação, exercícios e glicemia registrados, pontos de atenção para anotar no diário de consulta e reforce o aviso de segurança. NÃO sugira doses de insulina nem mudanças medicamentosas.`;

    const interaction = await runAiInteraction(ai, {
      input: prompt,
      system_instruction: `Você é um assistente educativo de organização para pessoas com diabetes. ${DIABETES_SAFETY_SYSTEM}`,
      store: false,
    });

    res.json({ insights: interaction.output_text?.trim() || '' });
  } catch (err) {
    console.error('diabetes-insights error:', err);
    const safe = getSafeErrorMessage(err);
    res.status(safe.status).json({ error: safe.message });
  }
});

// --- Vite Dev Middleware / Production Static Assets ---
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`meushape server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
