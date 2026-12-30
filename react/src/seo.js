export const pages = new Map([
  ['/', ['Workout Tracker, Form Coach & Food Diary | FitLife', 'Track sets and reps, check exercise form with your camera and log meals. Explore gentle exercises for older adults and practical nutrition guides.']],
  ['/workout', ['Workout Log & Live Exercise Form Coach | FitLife', 'Log sets, reps and weights, time rests and check your form on six exercises. Camera frames stay on your device.']],
  ['/nutrition', ['Food Diary, Calorie Tracker & Meal Planner | FitLife', 'Log meals, review calories and macros, and plan what to eat next. Browse ingredient guides and meal ideas from salmon to quinoa.']],
  ['/senior-wellness', ['Chair Exercises & Senior Wellbeing | FitLife', 'Try seated exercises, supported balance practice and chair yoga. Explore nutrition for older adults and track water, sleep and daily routines.']],
  ['/natural-wellness', ['Food, Herbs & Natural Wellness Guides | FitLife', 'Compare evidence, precautions and medication interactions for foods and traditional remedies, from DASH nutrition to ginger for nausea.']],
  ['/faq', ['FitLife FAQ | Training, Equipment & Nutrition Tracking', 'Learn how FitLife plans workouts, what equipment you need and how to track food and daily nutrition.']],
]);

export function metadata(pathname, origin) {
  const path = pathname.replace(/\/+$/, '') || '/';
  const page = pages.get(path === '/home' ? '/' : path);
  const [title, description] = page || ['FitLife — Training Journal', 'Manage your FitLife account and training journal.'];
  const url = page && origin ? origin + (path === '/home' ? '/' : path) : null;
  const tags = [
    ['meta',{name:'robots',content: url && path !== '/home' ? 'index,follow,max-image-preview:large' : 'noindex,follow'}],
    ['meta',{name:'description',content:description}],
    ['meta',{property:'og:title',content:title}],
    ['meta',{property:'og:description',content:description}],
    ['meta',{property:'og:type',content:'website'}],
    ['meta',{property:'og:site_name',content:'FitLife'}],
    ['meta',{name:'twitter:card',content:'summary_large_image'}],
  ];
  if (url) tags.push(['link',{rel:'canonical',href:url}], ['meta',{property:'og:url',content:url}],
    ['meta',{property:'og:image',content:origin+'/fitlife-share.webp'}]);
  const schema = page && {'@context':'https://schema.org','@type':path==='/'?'WebSite':'WebPage',
    name:path==='/'?'FitLife':title,description,inLanguage:'en',...(url && {url})};
  return {title,tags,schema};
}
