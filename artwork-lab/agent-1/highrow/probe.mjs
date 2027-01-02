import {assembly} from './scene.mjs'
import {solveArm} from '../../character/articulated.mjs'
import {unit,len,sub} from '../../renderer/geometry.mjs'
const frames=Array.from({length:21},(_,i)=>assembly(i/20))
const scores=[]
for(const y of [.25,.45,.65,.85,1.05])for(const z of [-.25,-.36,-.45,-.54,-.6])for(const x of [300,450,620])for(const yy of [-450,-220,-60])for(const h of [1150,1250,1360,1460,1580])for(const dh of [160,300,450,550]){
 let score=0,last=null
 const path=[]
 for(const [i,{arms,pose}] of frames.entries()){
 const l=arms[1],t=i/20,a=solveArm(pose.arms[1].S,1,{hand:l.hand,rail:l.rotate(unit([1,y,z])),pole:[x,yy,h-dh*t],wristLimit:26})
 let [u,v,w]=a.elbow
 if(u<166||last&&len(sub(last,a.elbow))>76)score+=1e5
 score+=len(sub(a.elbow,[200+178*t,260-330*t,1500-526*t]))+a.bend*1.6+Math.abs(z+.52)*140+Math.abs(y-.64)*100
 last=a.elbow
 path.push([u,v,w,a.bend].map(Math.round))
 }
 scores.push({x,yy,h,dh,y,z,score,path})
}
console.log(scores.sort((a,b)=>a.score-b.score)[0])

