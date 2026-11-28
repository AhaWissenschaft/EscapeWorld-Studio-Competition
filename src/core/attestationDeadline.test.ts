import {test} from 'node:test';
import assert from 'node:assert/strict';
import {awaitAttestation} from './attestationDeadline';
const reason = /App Check did not issue an attestation token/;
test('success',async()=>assert.deepEqual(await awaitAttestation(async()=>({token:'synthetic'})),{token:'synthetic'}));
test('rejection normalized',async()=>assert.rejects(awaitAttestation(async()=>{throw Error('secret');}),reason));
test('stall',async()=>assert.rejects(awaitAttestation(()=>new Promise(()=>{}),5),reason));
test('late rejection handled',async()=>{await assert.rejects(awaitAttestation(()=>new Promise((_,reject)=>setTimeout(()=>reject(Error('late')),20)),5),reason);await new Promise(r=>setTimeout(r,30));});
test('sync throw normalized',async()=>assert.rejects(awaitAttestation(()=>{throw Error('secret');}),reason));
