import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sameSpot} from './spotSelection.js';
test('a selected household highlights its shared building marker',()=>{
  assert.equal(sameSpot({type:'home',id:'home-1',buildingId:'A'},{type:'resident',id:7,buildingId:'A'}),true);
  assert.equal(sameSpot({type:'home',buildingId:'B'},{type:'resident',buildingId:'A'}),false);
});
test('facility selection is independent of household ids and does not match missing ids',()=>{
  const facility={type:'facility',id:7};
  assert.equal(sameSpot(facility,{...facility}),true);
  assert.equal(sameSpot(facility,{type:'resident',id:7}),false);
  assert.equal(sameSpot({type:'facility'},{type:'facility'}),false);
  assert.equal(sameSpot(facility,null),false);
});
