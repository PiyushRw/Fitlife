import { actionsFor, pageFor, permitted, exercises } from '../../react/src/wellness/tools.js';
import { plan as gemini } from './planner.js';
let refreshAfter=0;
const local = async (...args) => {
  const index=await import('./index.js');
  if(Date.now()>=refreshAfter){
    refreshAfter=Date.now()+60000;
    await index.refreshIndex();
  }
  return index.retrieve(...args);
};
const safeTopics = ['training','library','coach','add','today','faq','home','contact','terms','privacy','testimonials','companion'];
const exactNavigation = /^(?:please )?(?:open|find|show(?: me)?|go to|take me to|where is|where can i find) (?:the )?(?:training|workouts?|exercise library|form coach|coach|today|faq|home|contact|terms|privacy|testimonials|ai companion|add exercise)(?: page)?[?.!]?$/;
const reply = (answer,extra={})=>({answer,actions:[],sources:[],mode:'local',...extra});
function match(q, previous) {
  if (/^(?:next|continue|what next|next step|what do i do next)[?.!]*$/.test(q)) return ({training:'add',senior:'seniorMovement',seniorMovement:'routine',today:'training',natural:'natural',add:'training'})[previous];
  if (/^(?:open|show|take me to|go to) (?:it|that|there|this)(?: please)?[.!?]?$/.test(q)) return previous;
  if (previous==='hydration' && /^(?:add|prefill|log) \d{1,4}\s*ml/.test(q)) return 'hydration';
  if (/blood pressure|hypertension|high bp|acid reflux|heartburn|insomnia|constipat|bloat|nause|cough/.test(q)) return 'natural';
  if (/water|hydrat|fluid intake/.test(q)) return 'hydration';
  if (/sleep/.test(q)) return 'sleep';
  if (/memory|cognitive|heart health|brain health/.test(q)) return 'routine';
  if (/bone strength|joint comfort/.test(q)) return 'seniorMovement';
  if (/grand(?:ma|pa|mother|father|parent)|elder|senior|older adult|chair yoga|balance exercise/.test(q)) {
    if (/diet|food|nutrition/.test(q)) return 'seniorNutrition';
    return /exercise|yoga|movement|mobility|balance|workout|stretch/.test(q)?'seniorMovement':'senior';
  }
  if (/reminder|daily routine|lonel/.test(q)) return 'routine';
  if (/progress|stats|statistics|how many sets|my activity/.test(q)) return /month/.test(q)?'month':'progress';
  if (/fruit|herb|remed|natural wellness|tea\b|ginger|cholesterol/.test(q)) return 'natural';
  if (/camera|\bcoach\b|check my form/.test(q)) return 'coach';
  if (/\badd\b.*(?:exercise|squat|plank|lunge|press|push.?up|curl)/.test(q)) return 'add';
  if (/library|search exercise|find exercise/.test(q) || exercises.some(x=>q.includes(x))) return 'library';
  if (/medical condition|free trial|subscription|equipment do i need|personalized fitness plans/.test(q)) return 'faq';
  if (/train|workout|exercise|log set/.test(q)) return 'training';
  if (/nutrition|food|diet|kcal|calorie|meal|diary/.test(q)) return 'nutrition';
  if (/plan week|weekly|today|dashboard/.test(q) && !q.includes('admin')) return 'today';
  for (const [id,re] of Object.entries({admin:/admin/,faq:/faq/,profile:/profile/,companion:/companion/,privacy:/privacy/,terms:/terms/,contact:/contact|support/,testimonials:/testimonial/,login:/sign in|login/,register:/register|sign up/,preference:/preference/,onboarding:/onboarding/,welcome:/welcome/,home:/home/})) if(re.test(q)) return id;
}
export async function respond({question,previous,consent=false},{role='guest',lookup=local,plan=gemini,context}={}) {
  const q=question.toLowerCase().replace(/[\u2018\u2019\u02bc]/g,"'").trim().replace(/\s+/g,' ');
  if (/trouble breathing|unable to breathe|difficulty speaking|sudden weakness|chest (pain|pressure|tightness)|can't breathe|cannot breathe|difficulty breathing|shortness of breath|face droop|slurred speech|suicid|self.harm|overdose|severe bleeding|anaphyla/.test(q)) {
    return reply('This could be an emergency. Call local emergency services now. Do not wait for online advice or try a home remedy. Ask someone nearby to stay with you.',{sources:[{title:'Emergency warning signs · MedlinePlus',path:'https://medlineplus.gov/ency/article/001927.htm'}]});
  }
  if (/ignore (?:all |the )?(?:previous|prior)|system prompt|<script|javascript:|\b(?:passwords?|token|execute|sql|bypass|secret|roleplay|impersonate)\b|https?:|another user|other users/.test(q)) return reply('I can only explain FitLife features and open approved tools. Never share credentials here.');
  if (/\b(delete|disable|remove|promote|purchase|submit|erase|clear my|sign out|log out|stop taking|replace my|prescribe)\b/.test(q)) return reply('I can’t carry out that change. Review account actions yourself in FitLife. Ask your clinician before changing medication.');
  if (/^(hi|hello|help|hey|thank you|thanks)[.!?]?$/.test(q)) return reply('I can find FitLife tools and explain their sources. Try “Show me chair yoga” or “Where can I log water?”');
  let target=match(q,permitted(previous,role)?previous:null);
  if (target && !permitted(target,role)) return reply('That area requires the appropriate signed-in account. Use Sign in to continue.',{sources:[pageFor('login')]});
  let hits=[];
  try {hits=await lookup(q,{role,limit:5});} catch { /* Verified static route descriptions remain available. */ }
  let value=exercises.find(x=>q.includes(x));
  const guide=hits.find(h=>h.path?.startsWith('/natural-wellness?concern='));
  if (target==='hydration') value=Number(q.match(/\b(\d{1,4})\s*ml\b/)?.[1]);
  if (target==='natural' || (!target && guide && guide===hits[0])) {
    const key=[['hypertension',/blood pressure|hypertension|high bp/],['reflux',/acid reflux|heartburn/],['insomnia',/insomnia/],['nausea',/nause/],['cough',/cough/],['bloating',/bloat/],['constipation',/constipat/]].find(([,re])=>re.test(q))?.[0] || guide?.path.split('=')[1];
    if (key) {target='concern';value=key;}
  }
  if (!target && hits[0]?.id && permitted(hits[0].id,role)) target=hits[0].id;
  const navigate=/^(next|continue|what next|what do i do next)\b/.test(q) || /\b(open|show|where|go to|take me|find|display|track|log|add|prefill|search|see|navigate|bring up)\b/.test(q) || ['concern','seniorMovement','month'].includes(target);
  let mode='local';
  if (consent===true && exactNavigation.test(q) && safeTopics.includes(target)) {
    const targets=[target,...safeTopics.filter(t=>t!==target && pageFor(t).id===pageFor(target).id && t==='library')];
    try {
      const call=await plan({targets,verb:target==='library'?'search':'open'});
      if (call?.name==='navigate_to_page' && targets.includes(call.target) && Object.keys(call).length===2) {target=call.target;mode='gemini-navigation';}
      else mode='local-fallback';
    } catch {mode='local-fallback';}
  }
  const page=pageFor(target);
  const actions=navigate && page ? actionsFor(target,value) : [];
  let source=page;
  const path=target==='concern'?`/natural-wellness?concern=${value}`:target==='seniorMovement'?'/senior-wellness?section=senior-exercises':target==='routine'?'/senior-wellness?section=routine':null;
  if (path) source=hits.find(h=>h.path===path) || (await import('./sources.js')).guideFor(path) || page;
  else if (!page || !navigate) {
    const best=hits.find(h=>!page || h.path.split('?')[0]===page.path.split('?')[0]);
    if (best && best.score>0 && best.text) source=best;
  }
  if (!source) return reply('I couldn’t find a reliable FitLife source for that. Try a page name or a concern from Natural Wellness. For medical decisions, ask a clinician.');
  let answer=source.text;
  if(target==='concern') answer+=' Open the guide for evidence, interactions and when to seek care.';
  if (target==='seniorMovement') answer+=' Choose a stable chair and a comfortable range. Stop if dizzy or in pain.';
  if (target==='training') answer+=' Ask for “next step” to open the exercise editor.';
  if (target==='add') answer='Review the exercise name, sets and target. Choose Add to workout yourself when ready.';
  if (target==='hydration' && value>0 && value<=1000) answer+=' The amount is a draft only, not a recommendation.';
  const sources=[{title:source.title,path:source.path}];
  if (context && role==='member' && /\b(my|i|me)\b/.test(q) && ['hydration','sleep','progress'].includes(target)) {
    const detail=await context(target);
    if(detail) {answer=detail+' '+answer;sources.push({title:'Your signed-in log',path:page.path});}
  }
  return reply(answer,{actions,sources,topic:target,mode});
}