export async function packageCanvas(file,crop,turns,maxEdge,maxScale=1) {
  if(file.size > 12*1024*1024)throw Error('Choose an image smaller than 12 MB.');
  const bitmap=await createImageBitmap(file);
  try {
    const x=(crop?.x??0)*bitmap.width, y=(crop?.y??0)*bitmap.height;
    const w=(crop?.w??1)*bitmap.width, h=(crop?.h??1)*bitmap.height;
    const scale=Math.min(maxScale,maxEdge/Math.max(w,h));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round((turns%2?h:w)*scale));
    canvas.height=Math.max(1,Math.round((turns%2?w:h)*scale));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(turns*Math.PI/2);
    ctx.drawImage(bitmap,x,y,w,h,-w*scale/2,-h*scale/2,w*scale,h*scale);
    return canvas;
  } finally {bitmap.close();}
}
