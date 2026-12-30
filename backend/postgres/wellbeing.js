import AppError from '../utils/appError.js';
const text = x => typeof x === 'string' && x.trim().length && x.length <= 100 && !/[\x00-\x1f<>]/.test(x);
const list = x => Array.isArray(x) && x.length <= 30 && x.every(text);
const object = (x,rules) => !!x && typeof x === 'object' && !Array.isArray(x) &&
  Object.keys(x).every(k => Object.hasOwn(rules,k) && rules[k](x[k]));
const reminder = x => x && Object.keys(x).length === 2 && object(x,{
  label:text, time:t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t),
});
const profile = x => object(x,{
  age:n => Number.isInteger(n) && n >= 18 && n <= 120, conditions:list, limitations:list,
  lifestyle:text, largeText:v => typeof v === 'boolean',
  reminders:v => Array.isArray(v) && v.length <= 16 && v.every(reminder),
});
const entry = x => object(x,{
  waterMl:n => Number.isInteger(n) && n >= 0 && n <= 30000,
  sleepHours:n => Number.isFinite(n) && n >= 0 && n <= 24, completed:list,
});
export function validDay(day) {
  return typeof day === 'string' && /^20\d\d-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day);
}
export const wellbeing = db => async (req,res) => {
  const owner = req.user.id;
  const save = req.method === 'PUT';
  const data = save ? req.body : req.query;
  if (!validDay(data?.day) || (save && (Object.keys(data).length !== 2 || !object(data,{day:validDay,profile,entry})))) {
    throw new AppError('Check the date and wellbeing fields.',400);
  }
  const {day} = data;
  if (save && data.profile) await db.query(`INSERT INTO fitlife.wellbeing_profiles(user_id,profile) VALUES($1,$2)
    ON CONFLICT(user_id) DO UPDATE SET profile=excluded.profile`, [owner,data.profile]);
  if (save && data.entry) await db.query(`INSERT INTO fitlife.wellbeing_days(user_id,day,entry) VALUES($1,$2,$3)
    ON CONFLICT(user_id,day) DO UPDATE SET entry=excluded.entry`, [owner,day,data.entry]);
  const {rows:history} = await db.query(`SELECT to_char(day,'YYYY-MM-DD') AS day,entry FROM fitlife.wellbeing_days
    WHERE user_id=$1 AND day BETWEEN $2::date - 6 AND $2::date ORDER BY day DESC`,[owner,day]);
  const {rows} = await db.query('SELECT profile FROM fitlife.wellbeing_profiles WHERE user_id=$1',[owner]);
  res.set('Cache-Control','private, no-store').json({success:true,data:{day,profile:rows[0]?.profile ?? {},entry:history.find(item=>item.day===day)?.entry ?? {},history}});
};
