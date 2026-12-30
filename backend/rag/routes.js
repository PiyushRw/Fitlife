import AppError from '../utils/appError.js';
import {respond} from './agent.js';
import {validDay} from '../postgres/wellbeing.js';
import {saveChat} from '../postgres/assistant.js';

// Scope is derived only from authenticatedUser; no client-provided account identifiers.
async function get_user_context(db,userId,day,target) {
  if (!validDay(day)) return '';
  if (target==='hydration'||target==='sleep') {
    const {rows:[row]}=await db.query('SELECT entry FROM fitlife.wellbeing_days WHERE user_id=$1 AND day=$2',[userId,day]);
    const count=row?.entry?.[target==='hydration'?'waterMl':'sleepHours'];
    return count==null?'No entry for this date yet.':`Logged on ${day}: ${count} ${target==='hydration'?'ml':'hours'}.`;
  }
  const {rows:[row]}=await db.query('SELECT journal FROM fitlife.workout_journals WHERE user_id=$1',[userId]);
  const history=row?.journal.history??[];
  return `${history.length} finished workouts in your saved journal (up to 100 retained).`;
}
export const guideRoute=(db,authenticate)=>async(req,res)=>{
  const body=req.body;
  const keys=['question','previous','consent','day','save'];
  if (typeof body?.question!=='string'||!body.question.trim()||body.question.length>600||
    Object.keys(body).some(k=>!keys.includes(k))||
    (body.previous!=null && (typeof body.previous!=='string'||body.previous.length>40))||
    [body.consent,body.save].some(f=>f!==undefined && typeof f!=='boolean')||
    (body.day!==undefined && !validDay(body.day))) throw new AppError('Invalid guide request',400);
  const user=await authenticate(req);
  if ((req.get('Authorization') || body.save) && !user) throw new AppError('Sign in again',401);
  const role=!user?'guest':user.isAdmin?'admin':'member';
  const advice=await respond(body,{role,context:t=>get_user_context(db,user.id,body.day,t)});
  if(body.save) await saveChat(db,user.id,'fitness-advice',{answer:advice.answer,sources:advice.sources},{question:body.question});
  res.json({success:true,data:{advice}});
};