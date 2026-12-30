import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { metadata } from '../seo';

export default function SearchMetadata() {
  const {pathname} = useLocation();
  useEffect(() => {
    const {title,tags,schema} = metadata(pathname, document.querySelector('meta[name="fitlife-origin"]')?.content);
    document.title = title;
    document.head.querySelectorAll('[data-fitlife-seo]').forEach(node=>node.remove());
    if (schema) tags.push(['script',{type:'application/ld+json'}]);
    for (const [tag,attrs] of tags) {
      const node=document.createElement(tag);
      node.dataset.fitlifeSeo='';
      for (const [name,value] of Object.entries(attrs)) node.setAttribute(name,value);
      if(tag==='script') node.textContent=JSON.stringify(schema);
      document.head.append(node);
    }
  }, [pathname]);
  return null;
}