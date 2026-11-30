import {expect,it} from 'vitest';
import {prioritizeConnectable,capabilitySchema} from '@/lib/collaboration-capabilities';
it('preserves eligibility and relevance while connected verified profiles win equal-score ties',()=>{
 const rows=[{creatorId:'unverified',score:80,status:'eligible'},{creatorId:'connected',score:80,status:'eligible'},{creatorId:'better-fit',score:90,status:'eligible'},{creatorId:'hold',score:100,status:'hold'}];
 const facts=new Map([['connected',{id:'connected',verified:true,contactAvailable:true}],['hold',{id:'hold',verified:true,contactAvailable:true}]]);
 expect(prioritizeConnectable(rows,facts).map(x=>x.creatorId)).toEqual(['better-fit','connected','unverified','hold']);
 expect(rows[0].creatorId).toBe('unverified');
});
it('does not infer verification or contact rights from missing or private data',()=>{
 expect(capabilitySchema.safeParse([{id:'example',verified:true,contactAvailable:true,owner_id:'private'}]).success).toBe(false);
 const rows=[{creatorId:'first',score:80,status:'eligible'},{creatorId:'second',score:80,status:'eligible'}];
 expect(prioritizeConnectable(rows,new Map())).toEqual(rows);
});
