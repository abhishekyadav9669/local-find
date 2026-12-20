import test from 'node:test';
import assert from 'node:assert/strict';
import {leaveState} from '../src/workspace/state.mjs';

test('clean workspaces permit navigation',()=>{
  assert.equal(leaveState([]),'clear');
  assert.equal(leaveState([{dirty:false,busy:false}]),'clear');
});
test('any unsaved child form protects the workspace',()=>{
  assert.equal(leaveState([{dirty:false,busy:false},{dirty:true,busy:false}]),'dirty');
});
test('active save or photo processing takes precedence over discard',()=>{
  assert.equal(leaveState([{dirty:true,busy:false},{dirty:false,busy:true}]),'busy');
});
