import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoadRouter } from './roadRoutes.js';
const road = (coordinates, properties={}) => ({type:'Feature',properties:{class:'residential',...properties},geometry:{type:'LineString',coordinates}});
test('route follows a road detour instead of drawing a line across a block', () => {
  const route=createRoadRouter([road([[0,0],[0,.002],[.002,.002],[.002,0]])],[0,0]);
  const path=route([.002,0]);
  assert.ok(path.length>=4);
  assert.ok(path.some(p=>p[1]>.0019));
  assert.deepEqual(path[0],[0,0]);
});
test('intersecting streets connect at their crossing', () => {
  const route=createRoadRouter([road([[-.002,0],[.002,0]]),road([[0,-.002],[0,.002]])],[-.002,0]);
  assert.ok(route([0,.002]).some(p=>Math.abs(p[0])<1e-8&&Math.abs(p[1])<1e-8));
});
test('unreachable or distant homes have no fabricated straight-line route', () => {
  const route=createRoadRouter([road([[0,0],[.002,0]]),road([[.01,.01],[.012,.01]])],[0,0]);
  assert.equal(route([.01,.01]),null);
  assert.equal(route([1,1]),null);
});
