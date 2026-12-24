import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculatePricing} from '../src/pricing.mjs';

const base = {
  pickup: '2027-01-10T10:00:00Z', dropoff: '2027-01-11T10:00:00Z',
  billingMode: 'daily', paymentMethod: 'card',
};
const quote = (changes = {}) => calculatePricing({...base, ...changes});
const receipt = changes => {
  const result = quote(changes);
  assert.equal(result.ok, true);
  return result.receipt;
};

test('exact 24 hours and omitted extras: one daily unit', () => {
  const r = receipt();
  assert.equal(r.period.days, 1);
  assert.deepEqual(r.lines, [{code:'DAILY',quantity:1,unitCents:12000,amountCents:12000}]);
  assert.equal(r.totalCents, 12000);
});
test('rounds partial day up, not calendar date count', () => {
  assert.equal(receipt({dropoff:'2027-01-11T10:00:01Z'}).period.days, 2);
  assert.equal(receipt({dropoff:'2027-01-10T10:00:01Z'}).totalCents, 12000);
});
test('monthly blocks and remainder daily charges', () => {
  const r = receipt({dropoff:'2027-03-13T10:00:00Z',billingMode:'monthly'});
  assert.equal(r.period.days,62);
  assert.deepEqual(r.lines.map(({code,quantity})=>[code,quantity]), [['MONTHLY_BLOCK',2], ['DAILY',2]]);
  assert.equal(r.totalCents,504000);
});
test('30 billable days exactly: one monthly block', () => {
  assert.equal(receipt({dropoff:'2027-02-09T10:00:00Z',billingMode:'monthly'}).totalCents,240000);
});
test('daily mode is explicit even for 30 days', () => {
  assert.equal(receipt({dropoff:'2027-02-09T10:00:00Z'}).totalCents,360000);
});
test('optional mileage and transfer fees', () => {
  const r = receipt({extraKm:10,differentReturnLocation:true});
  assert.equal(r.totalCents,22250);
  assert.equal(r.lines[1].amountCents,1750);
  assert.equal(r.lines[2].amountCents,8500);
});
test('Pix half-up integer-cent discount', () => {
  const r = receipt({extraKm:2,paymentMethod:'pix'});
  assert.equal(r.subtotalCents,12350);
  assert.equal(r.paymentDiscountCents,371); // 370.5 -> 371
  assert.equal(r.totalCents,11979);
});
test('illustrative complete receipt from fixture', () => {
  const fixture = JSON.parse(readFileSync(new URL('../examples/pricing-request.json', import.meta.url)));
  const result = calculatePricing(fixture);
  assert.equal(result.receipt.period.days,32);
  assert.equal(result.receipt.subtotalCents,281250);
  assert.equal(result.receipt.paymentDiscountCents,8438);
  assert.equal(result.receipt.totalCents,272812);
  assert.equal(result.simulation,true);
  assert.equal(result.externalWrite,false);
  assert.equal(result.paid,false);
  assert.equal(result.reserved,false);
  assert.deepEqual(calculatePricing(fixture),result);
});
for (const [label, changes, code] of [
  ['equal dates',{dropoff:base.pickup},'INVALID_PERIOD'],
  ['reversed dates',{dropoff:'2027-01-09T10:00:00Z'},'INVALID_PERIOD'],
  ['impossible February date',{dropoff:'2027-02-30T10:00:00Z'},'INVALID_PERIOD'],
  ['timezone offset rejected',{dropoff:'2027-01-11T10:00:00-03:00'},'INVALID_PERIOD'],
  ['date only',{dropoff:'2027-01-11'},'INVALID_PERIOD'],
  ['over 365 days',{dropoff:'2028-01-11T10:00:00Z'},'PERIOD_LIMIT'],
  ['monthly under minimum',{billingMode:'monthly'},'MONTHLY_MINIMUM'],
  ['unknown mode',{billingMode:'weekly'},'INVALID_BILLING_MODE'],
  ['unknown payment',{paymentMethod:'cash'},'INVALID_PAYMENT_METHOD'],
  ['negative mileage',{extraKm:-1},'INVALID_EXTRA_KM'],
  ['fractional mileage',{extraKm:1.2},'INVALID_EXTRA_KM'],
  ['string mileage',{extraKm:'10'},'INVALID_EXTRA_KM'],
  ['excessive mileage',{extraKm:10001},'INVALID_EXTRA_KM'],
  ['null mileage',{extraKm:null},'INVALID_EXTRA_KM'],
  ['invalid transfer',{differentReturnLocation:'true'},'INVALID_TRANSFER'],
  ['client price override',{dailyCents:1},'UNKNOWN_FIELD'],
]) {
  test(label, () => assert.deepEqual(quote(changes),{ok:false,code,simulation:true,externalWrite:false}));
}
test('rejects non-object payload', () => {
  for (const invalid of [null, undefined, [], 1, 'payload']) {
    assert.equal(calculatePricing(invalid).code,'INVALID_INPUT');
  }
});
test('upper limits produce safe nonnegative integer amounts and balanced receipt', () => {
  const r=receipt({dropoff:'2028-01-10T10:00:00Z',extraKm:10000,differentReturnLocation:true,paymentMethod:'pix'});
  assert.equal(r.period.days,365);
  assert.ok(Number.isSafeInteger(r.totalCents) && r.totalCents>=0);
  assert.equal(r.lines.reduce((s,l)=>s+l.amountCents,0),r.subtotalCents);
  assert.equal(r.subtotalCents-r.paymentDiscountCents,r.totalCents);
});
