import AppError from '../utils/appError.js';

export async function generateWithGemini({ prompt, json = false, image, maxOutputTokens = 4096, timeoutMs = 30000, responseSchema }) {
  const { GEMINI_API_KEY: key, GEMINI_MODEL: model } = process.env;
  if (!key || !model || !/^[a-z0-9][a-z0-9.-]*$/i.test(model)) {
    throw new AppError('AI generation is not configured', 503);
  }
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-goog-api-key': key },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, ...(image ? [{ inlineData: image }] : [])] }],
      generationConfig: { maxOutputTokens, ...(responseSchema && { responseSchema, temperature:0 }), ...(json && { responseMimeType: 'application/json' }) },
    }),
  });
  if (!response.ok) throw new Error('AI provider returned an error');
  const body = await response.json();
  const text = body.candidates?.[0]?.content?.parts?.filter(part => typeof part.text === 'string' && !part.thought)
    .map(part => part.text).join('').trim();
  if (!text) throw new Error('AI provider returned no content');
  return json ? JSON.parse(text) : text;
}

export function aiGenerator(generate = generateWithGemini) {
  return async input => {
    try {
      return await generate(input);
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 503) throw new AppError('AI generation is unavailable', 503);
      throw new AppError('AI generation is unavailable', 502);
    }
  };
}