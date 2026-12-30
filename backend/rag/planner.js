import { generateWithGemini } from '../postgres/gemini.js';
// The only inputs to the external model are fixed public capability IDs and verbs.
export async function plan({targets,verb}) {
  return generateWithGemini({json:true,maxOutputTokens:512,timeoutMs:5500,
    responseSchema:{type:'OBJECT',properties:{name:{type:'STRING',enum:['navigate_to_page']},target:{type:'STRING',enum:targets}},required:['name','target']},prompt:
    `Choose one FitLife navigation function matching ${verb}. Return only JSON {"name":"navigate_to_page","target":"ID"}. Allowed IDs in relevance order: ${targets.join(', ')}.`});
}