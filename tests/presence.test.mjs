import test from 'node:test';
import assert from 'node:assert/strict';
import {PresenceLeases,isRoleOnline} from '../src/presence.mjs';

test('Same-role tabs have separate leases and an expired tab cannot remove its active peer',()=>{
  const s={id:'s',tokens:{michael:'m',liv:'l'},presence:{michael:0,liv:0}},leases=new PresenceLeases();
  assert.equal(leases.touch(s,'michael','first',100000),true);
  assert.equal(leases.touch(s,'michael','second',105000),false);
  leases.prune(113000);
  assert.equal(isRoleOnline(s,'michael',113000),true);
  assert.equal(isRoleOnline(s,'liv',113000),false);
  assert.equal(isRoleOnline(s,'michael',117001),false);
  assert.equal(leases.touch(s,'michael','second',117001),true);
  assert.equal(s.presence.michael,117001);
  leases.prune(130000);assert.equal(leases.sessions.size,0);
});

test('Presence is explicit, bounded and cannot be supplied by another role or an inherited identifier',()=>{
  const s={id:'s',tokens:{michael:'m',liv:'l'},presence:{michael:0,liv:0}},leases=new PresenceLeases({maxClients:2});
  leases.touch(s,'michael','first',100000);leases.touch(s,'liv','second',100000);
  assert.throws(()=>leases.touch(s,'michael','third',100000),/Too many/);
  assert.throws(()=>leases.touch(s,'constructor','x',100000),/Invalid/);
  assert.throws(()=>leases.touch(s,'michael',{},100000),/Invalid/);
  leases.prune(113000);
  leases.touch(s,'michael','third',113000);assert.equal(leases.sessions.size,1);
});
