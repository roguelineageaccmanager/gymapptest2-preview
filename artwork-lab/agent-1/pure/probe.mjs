import {assembly,variants} from './scene.mjs'
for(const v of variants.filter(v=>!v.includes('Single')&&!v.includes('Overhand'))){
 console.log(v)
 for(let i=0;i<11;i++)try{
 const {arms,pose}=assembly(v,i/10),a=pose.arms[1],f=v=>v.map(Math.round)
 if(i%2===0)console.log(i,f(a.hand),f(a.elbow),f([a.flex,a.bend]),'horn',f(arms[1].horn))
 }catch(err){console.log(i,err.message)}
}
