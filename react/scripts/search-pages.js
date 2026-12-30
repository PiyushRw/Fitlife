import { copyFile,readFile,writeFile } from 'node:fs/promises';
import {join} from 'node:path';
import process from 'node:process';
import {metadata,pages} from '../src/seo.js';

const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function originFor(env) {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') return '';
  const configured = env.VITE_SITE_URL || (process.env.VERCEL_ENV === 'production' && process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
  if (!configured) return '';
  const url=new URL(configured);
  if(url.protocol!=='https:' || url.href!==url.origin+'/' || url.hostname==='localhost' || url.hostname.startsWith('127.')) throw new Error('Use a public HTTPS origin in VITE_SITE_URL, with no path or credentials');
  return url.origin;
}
export function searchPages() {
  let origin,output;
  return {
    name:'fitlife-search-pages', apply:'build',
    configResolved(config) {
      origin=originFor(config.env);
      output=join(config.root,config.build.outDir);
    },
    async writeBundle(options) {
      output=options.dir || output;
      const template=await readFile(join(output,'index.html'),'utf8');
      const load=async name=>JSON.parse(await readFile(`src/wellness/${name}.json`,'utf8'));
      const [routes,senior,natural,guide]=await Promise.all(['routes','senior','natural','guides'].map(load));
      const topics={
        '/':routes.filter(r=>['training','coach','nutrition','senior','natural'].includes(r.id)),
        '/workout':routes.filter(r=>['training','coach'].includes(r.id)),
        '/nutrition':[...routes.filter(r=>r.id==='nutrition'),...guide.filter(g=>g.path==='/nutrition')],
        '/faq':guide.filter(g=>g.path==='/faq'), '/natural-wellness':natural, '/senior-wellness':senior,
      };
      const links=[...pages].map(([path,[title]])=>`<a href="${path}">${escape(title.split('|')[0].trim())}</a>`).join(' · ');
      const paths=new Set([...pages.keys(),...routes.map(r=>r.path.split('?')[0]),'/admin','/test','/home','/signout','/preferences']);
      for(const path of paths) {
        if (!/^\/[a-z-]*$/.test(path)) throw new Error('Invalid route');
        const {title,tags,schema}=metadata(path,origin);
        const head=tags.map(([tag,attrs])=>`<${tag} data-fitlife-seo ${Object.entries(attrs).map(([k,v])=>`${k}="${escape(v)}"`).join(' ')}>`).join('\n');
        const json=schema?`<script data-fitlife-seo type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script>`:'';
        const docs=topics[path];
        const main=docs?`<main class="journal-wrap journal-page"><h1>${escape(title.split('|')[0].trim())}</h1><p>${escape(schema.description)}</p>${docs.map(d=>`<section><h2>${escape(d.title)}</h2><p>${escape(d.text)}</p></section>`).join('')}<nav>${links}</nav><noscript>Enable JavaScript to use interactive tools.</noscript></main>`:'';
        const html=template.replace(/<title>.*?<\/title>/,()=>`<meta name="fitlife-origin" content="${escape(origin)}"><title>${escape(title)}</title>\n${head}\n${json}`).replace('<div id="root"></div>',()=>`<div id="root">${main}</div>`);
        await writeFile(join(output,(path.slice(1)||'index')+'.html'),html);
      }
      await copyFile('src/assets/images/workout-hero.webp',join(output,'fitlife-share.webp'));
      await writeFile(join(output,'robots.txt'),`User-agent: *\nAllow: /\n${origin?`Sitemap: ${origin}/sitemap.xml\n`:''}`);
      if(origin) await writeFile(join(output,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...pages.keys()].map(path=>`<url><loc>${origin}${path}</loc></url>`).join('\n')}\n</urlset>`);
      else this.info('No public origin: non-indexable build. Set VITE_SITE_URL for production.');
    },
  };
}