import AppError from '../utils/appError.js';

export async function analyzeFoodImage(imageBase64) {
  const { GEMINI_API_KEY: key, GEMINI_FOOD_MODEL: model } = process.env;
  if (!key || !model || !/^[a-z0-9][a-z0-9.-]*$/i.test(model)) {
    throw new AppError('Food image analysis is not configured', 503);
  }
  const bytes = Buffer.from(imageBase64, 'base64');
  const header = bytes.subarray(0, 12);
  const mimeType = header.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'image/jpeg'
    : header.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'image/png'
      : header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp'
        : null;
  if (!mimeType) throw new AppError('Please provide a JPEG, PNG or WebP image', 400);
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-goog-api-key': key },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      contents: [{ parts: [{ text: 'Identify whether the image clearly shows edible food. Return JSON with isFood (boolean). If true, also return foodName, description, category (protein, carbohydrates, fats, vegetables, fruits, dairy, grains, nuts-seeds, beverages, or supplements), confidence, and estimated calories, protein, carbohydrates, fats, fiber, sugar and sodium per 100 g as non-negative numbers (sodium in mg; protein, carbohydrates, fats, fiber and sugar in g). Otherwise return isFood: false.' },
        { inlineData: { mimeType, data: imageBase64 } }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });
  if (!response.ok) throw new Error('Food analysis provider returned an error');
  const body = await response.json();
  return JSON.parse(body.candidates?.[0]?.content?.parts?.find(part => typeof part.text === 'string' && !part.thought)?.text);
}
