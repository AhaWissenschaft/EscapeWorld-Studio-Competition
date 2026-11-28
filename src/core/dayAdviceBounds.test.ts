import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseAdvice} from './advice';
const valid = JSON.stringify({action:'check_receiver_position',explanation:'Check position.'});
test('valid fenced advice',()=>assert.equal(parseAdvice('```json\n'+valid+'\n```','optics').action,'check_receiver_position'));
test('oversized raw response rejected before parsing',()=>assert.throws(()=>parseAdvice(' '.repeat(4097)+valid,'optics'),/exceeds the advice limit/));
test('non-object responses rejected',()=>{for(const value of ['null','[]','42','"text"']) assert.throws(()=>parseAdvice(value,'optics'),/planning advice contract/);});
test('wrong domain and extra fields rejected',()=>{assert.throws(()=>parseAdvice(valid,'route'));assert.throws(()=>parseAdvice(JSON.stringify({...JSON.parse(valid),extra:true}),'optics'));});
