const test=require('node:test'),assert=require('node:assert');
const {dbKey}=require('../data/db-key.cjs');
test('db key: depends only on the master key',()=>{
  const a=Buffer.alloc(32,1);
  assert.match(dbKey(a),/^[0-9a-f]{64}$/);assert.strictEqual(dbKey(a),dbKey(Buffer.from(a)));
  assert.notStrictEqual(dbKey(a),dbKey(Buffer.alloc(32,2)));assert.throws(()=>dbKey(Buffer.alloc(6)));
});
