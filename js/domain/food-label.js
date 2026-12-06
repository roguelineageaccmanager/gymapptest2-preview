const patterns = {
  kcal:/\bkcal|^\s*calories\b/i, protein:/^\s*(?:prote[ií]n(?:e|es|as)?|eiwei(?:ß|ss))(?=[/\s\d]|$)/i, carbs:/kohlenhydrat|carbohydrat|carboidrati|hidratos de carbono/i,
  fat:/^\s*(?:total\s+)?(?:fett|fat|grassi|grasas)(?=[/\s\d])/i,
};

export function labelColumns(text) {
  const header = text.replace(/(per|pro|je)\s+100\s+m[iI]\b/g,'$1 100 ml');
  if (/\bper\s+1\s+(?:cup|container|piece|package)\b/i.test(header) && !/\b(?:per|pro|je)\s+100\s*(?:g|ml)\b/i.test(header))return ['portion'];
  const bases = [...header.matchAll(/(?:per|pro|je|\/)?\s*(100\s*(?:ml|g)\b|portion\b|serving\b)/gi)].map(m=>m[1].toLowerCase().replace(/\s/g,''));
  return [...new Set(bases.map(b=>b==='serving'?'portion':b))];
}

// Assign cells by their horizontal position when a header contains multiple bases.
function columnText(blocks,column){
  const lines=blocks?.flatMap(block=>block.paragraphs.flatMap(p=>p.lines)) || [];
  for(const header of lines){
    const words=header.words || [], centers=[];
    for(let i=0;i<words.length;i++){
      const word=words[i];
      if(/^100$/i.test(word.text) && /^(ml|g)$/i.test(words[i+1]?.text || '')){
        centers.push((word.bbox.x0+words[++i].bbox.x1)/2);
      }else if(/^(100(?:ml|g)|portion|serving)$/i.test(word.text))centers.push((word.bbox.x0+word.bbox.x1)/2);
    }
    if(centers.length<2 || column>=centers.length)continue;
    const left=column===0?-Infinity:(centers[column-1]+centers[column])/2;
    const right=column===centers.length-1?Infinity:(centers[column]+centers[column+1])/2;
    const namesEnd=centers[0]-(centers[1]-centers[0])/2;
    return lines.filter(line=>line.bbox.y0>=header.bbox.y1).map(line=>(line.words||[]).filter(w=>{
      const x=(w.bbox.x0+w.bbox.x1)/2;
      return x<namesEnd && !/\d/.test(w.text) || x>=left && x<right;
    }).map(w=>w.text).join(' ')).join('\n');
  }
}
export function parseLabel(text, column, blocks) {
  const perHundredGrams=labelColumns(text)[column]==='100g';
  const positioned=columnText(blocks,column);
  if(positioned){text=positioned;column=0;}
  const multiple=!positioned && labelColumns(text).length>1;
  const result = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^[\s|¦]+/, '').replace(/^(\s*(?:fat|fett|protein|eiweiß|carbohydrate|kohlenhydrate))\s*([OlI])\s*(mg|g)\b/i,(_,name,letter,unit)=>name+' '+(letter.toUpperCase()==='O'?'0':'1')+' '+unit);
    for (const [field,pattern] of Object.entries(patterns)) {
      if (!pattern.test(line)) continue;
      if(field==='kcal' && (/reference intake|daily diet|referenzmenge|8400\s*kj.*2[ ,.\s]?000\s*kcal/i.test(line)
        || !/energ[iyí]|brennwert|calor|^\s*\d/.test(line.toLowerCase())))continue;
      const caloriesHeading=field==='kcal' && /^\s*calories\s+\d/i.test(line) && !/kcal/i.test(line);
      const regex = caloriesHeading ? /calories\s+(\d+(?:[.,]\d+)?)/gi : field==='kcal' ? /(\d+(?:[.,]\d+)?)\s*kcal/gi : /(\d+(?:[.,]\d+)?)\s*(mg|g)\b/gi;
      const matches=[...line.matchAll(regex)];
      if(multiple && matches.length<labelColumns(text).length)continue;
      const match = matches[column];
      if(match && /[<>]\s*$/.test(line.slice(0,match.index)))continue;
      if (field==='kcal' && match) {
        const kj=[...line.matchAll(/(\d+(?:[.,]\d+)?)\s*k(?:j|\))(?=[\s/]|$)/gi)][column];
        const expected=kj && Number(kj[1].replace(',','.'))/4.184;
        if(kj && Math.abs(Number(match[1].replace(',','.'))-expected)>Math.max(3,expected*0.12))continue;
      }
      if (match) result[field]=Number(match[1].replace(',','.'))/(match[2]?.toLowerCase()==='mg'?1000:1);
    }
  }
  if(perHundredGrams)for(const key of ['fat','protein','carbs'])if(result[key]>100)delete result[key];
  return result;
}
