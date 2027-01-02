export function gap(m,groups){
 const y=m.bar[1],z=m.bar[2]
 let min=Infinity, contact
 for(const o of m.meshes)if(groups.includes(o.group)){
 const v=o.verts,f=o.faces
 for(let k=0;k<f.length;k+=3)for(let j=0;j<3;j++){
   const a=v[f[k+j]],b=v[f[k+(j+1)%3]],uy=b[1]-a[1],uz=b[2]-a[2]
   const lambda=Math.max(0,Math.min(1,((y-a[1])*uy+(z-a[2])*uz)/(uy*uy+uz*uz||1)))
   const q=(a[1]+lambda*uy-y)**2+(a[2]+lambda*uz-z)**2
   if(q<min){min=q;contact=[o.group,a[0]+lambda*(b[0]-a[0])]}
 }
 }
 return Math.sqrt(min)-14.5
}
