import { readFileSync } from 'node:fs';
export function guideFor(path) {
  const senior=path.startsWith('/senior-wellness');
  try {
    const docs=JSON.parse(readFileSync(new URL(`../../react/src/wellness/${senior?'senior':'natural'}.json`,import.meta.url)));
    const doc=docs.find(d=> (senior?d.section:d.id)===path.split('=')[1]);
    return doc && {title:doc.title,text:doc.text,path};
  } catch {return null;}
}
