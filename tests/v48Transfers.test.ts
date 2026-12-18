import test from 'node:test';
import assert from 'node:assert/strict';
import {publicChipTransfers} from '../src/v48/tactileState';

test('all-pay auction receipts send negative public costs towards the pool even without positive chip awards',()=>{
 assert.deepEqual(publicChipTransfers([{actorId:'winner',delta:-12},{actorId:'human',delta:0},{actorId:'other',delta:-8}]),[
  {actorId:'winner',direction:'to-pool'},{actorId:'other',direction:'to-pool'},
 ]);
});
test('public chip prizes fly towards seats and zero or invalid deltas create no false movement',()=>{
 assert.deepEqual(publicChipTransfers([{actorId:'human',delta:30},{actorId:'opponent',delta:-30},{actorId:'none',delta:0},{actorId:'invalid',delta:NaN}]),[
  {actorId:'human',direction:'to-seat'},{actorId:'opponent',direction:'to-pool'},
 ]);
});
test('receipt decoration is bounded, read-only and depends only on public deltas',()=>{
 const rows=Array.from({length:16},(_,i)=>({actorId:String(i),delta:i%2?2:-2})),before=JSON.stringify(rows);
 assert.equal(publicChipTransfers(rows).length,3);assert.equal(JSON.stringify(rows),before);
 assert.deepEqual(publicChipTransfers(rows),publicChipTransfers(rows.map(row=>({...row,secret:'never read'}))));
});
