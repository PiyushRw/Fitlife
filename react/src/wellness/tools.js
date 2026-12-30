import pages from './routes.json' with { type: 'json' };
const pageMap = new Map(pages.map(p=>[p.id,p]));
const tools = {
  seniorMovement:['senior','switch_tab','senior-exercises'],
  seniorNutrition:['senior','switch_tab','senior-nutrition'],
  routine:['senior','switch_tab','routine'],
  hydration:['water','switch_tab','hydration'], sleep:['sleep','switch_tab','sleep'],
  month:['progress','apply_filter','progress-period'],
  concern:['natural','search_content','natural-results'],
  library:['training','search_content','exercise-library'],
  add:['training','open_modal','exercise-editor'],
  coach:['coach','open_modal','form-coach'],
};
export const exercises = ['squat','push-up','lunge','bicep curl','plank','shoulder press','bench press'];
export const pageFor = target => pageMap.get(Object.hasOwn(tools,target) ? tools[target][0] : target);
export const permitted = (target,role) => {
  const page = pageFor(target);
  return page && (page.role === 'guest' || page.role === role);
};
export function actionsFor(target,value) {
  if (!pageFor(target)) return [];
  const spec = Object.hasOwn(tools,target) ? tools[target] : null;
  const calls = [{name:'navigate_to_page',target}];
  if (spec) calls.push({name:spec[1],target});
  if (target === 'month') calls[1].value='month';
  if (target === 'concern' && /^[a-z][a-z0-9-]{0,60}$/.test(value || '')) calls[1].value=value;
  if (target === 'library' && exercises.includes(value)) calls[1].value=value;
  if ((target==='hydration' && Number.isInteger(value) && value>0 && value<=1000) || (target==='add' && exercises.includes(value))) calls.push({name:'prefill_form',target,value});
  for (const name of ['scroll_to_section','highlight_element']) calls.push({name,target});
  return calls;
}
export function resolve(calls,role) {
  if (!Array.isArray(calls) || !calls.length || calls.length>6 || calls.some(c=>!c || typeof c.target!=='string')) return null;
  const target=calls[0].target;
  if (!permitted(target,role)) return null;
  const value=calls.find(c=>Object.hasOwn(c,'value'))?.value;
  const expected=actionsFor(target,value);
  if (calls.length!==expected.length || expected.some((e,i)=>Object.keys(e).length!==Object.keys(calls[i]).length || Object.entries(e).some(([k,v])=>calls[i][k]!==v))) return null;
  const page=pageFor(target);
  const [path,search]=page.path.split('?');
  const params=new URLSearchParams(search);
  const id=Object.hasOwn(tools,target) ? tools[target][2] : null;
  if (target==='month') params.set('period','month');
  if (page.id==='senior' && id) params.set('section',id);
  if (target==='concern' && value) params.set('concern',value);
  if (target==='hydration' && value) params.set('water',value);
  if (['add','library'].includes(target)) params.set(target,value || 'open');
  return {to:path+(params.size?'?'+params:''),id,title:page.title,target};
}
