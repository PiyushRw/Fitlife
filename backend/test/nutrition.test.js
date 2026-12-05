import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import router from '../routes/nutrition.js';
import { addFoodToDailyIntake, updateTargetNutrients } from '../controllers/NutritionController.js';
import { DailyIntake, Meal, NutritionPlan } from '../models/Nutrition.js';

const user = { id: '000000000000000000000001' };
const id = '000000000000000000000002';
const handler = (method, path) => router.stack.find(({ route }) =>
  route?.path === path && route.methods[method]).route.stack.at(-1).handle;

async function call(fn, req) {
  const res = {
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; }
  };
  await fn({ params: { id }, query: {}, user, ...req }, res, error => { throw error; });
  return res;
}

test('an owner can read a private plan through a visibility-scoped lookup', async (t) => {
  const plan = new NutritionPlan({ _id: id, createdBy: user.id, title: 'Fixture plan' });
  const populate = t.mock.method(plan, 'populate', async () => plan);
  const find = t.mock.method(NutritionPlan, 'findOne', async () => plan);
  t.mock.method(NutritionPlan, 'findById', () => ({ populate() { return this; }, then(resolve) { resolve(plan); } }));
  const res = await call(handler('get', '/plans/:id'));
  assert.equal(res.code, 200);
  assert.equal(res.body.data.title, 'Fixture plan');
  assert.deepEqual(find.mock.calls.map(call => call.arguments[0]), [
    { _id: id, $or: [{ isPublic: true }, { createdBy: user.id }] }
  ]);
  assert.deepEqual(populate.mock.calls[0].arguments[0].match, { createdBy: user.id });
});

test('anonymous readers get public plan metadata without meal details', async (t) => {
  const plan = new NutritionPlan({ _id: id, createdBy: user.id, title: 'Public fixture', isPublic: true,
    meals: [{ day: 1, meals: [new mongoose.Types.ObjectId()] }] });
  const find = t.mock.method(NutritionPlan, 'findOne', async () => plan);
  t.mock.method(plan, 'populate', async () => plan);
  const res = await call(handler('get', '/plans/:id'), { user: undefined });
  assert.equal(res.code, 200);
  assert.equal(res.body.data.toJSON().meals, undefined);
  assert.deepEqual(find.mock.calls[0].arguments[0], { _id: id, isPublic: true });
});

test('a plan with an owned fixture meal is saved under the current user', async (t) => {
  const mealId = String(new mongoose.Types.ObjectId());
  const count = t.mock.method(Meal, 'countDocuments', async () => 1);
  const save = t.mock.method(NutritionPlan.prototype, 'save', async function () { return this; });
  const res = await call(handler('post', '/plans'), { body: {
    title: 'Fixture plan', goal: 'health', targetCalories: 2000, meals: [{ day: 1, meals: [mealId] }]
  } });
  assert.equal(res.code, 201);
  assert.equal(save.mock.callCount(), 1);
  assert.equal(String(res.body.data.createdBy), user.id);
  assert.equal(res.body.data.isPublic, false);
  assert.deepEqual(count.mock.calls[0].arguments[0], { _id: { $in: [mealId] }, createdBy: user.id });
});

test('deleting your plan performs one owner-scoped write', async (t) => {
  const remove = t.mock.method(NutritionPlan, 'findOneAndDelete', async () => ({ _id: id }));
  t.mock.method(NutritionPlan, 'findById', async () => ({ createdBy: user.id }));
  t.mock.method(NutritionPlan, 'findByIdAndDelete', async () => ({}));
  const res = await call(handler('delete', '/plans/:id'));
  assert.equal(res.code, 200);
  assert.deepEqual(remove.mock.calls.map(call => call.arguments[0]), [{ _id: id, createdBy: user.id }]);
});

test('my meals list and count use the same owner filter', async (t) => {
  const meals = [{ name: 'Fixture breakfast' }];
  const find = t.mock.method(Meal, 'find', () => {
    const query = {};
    for (const key of ['populate', 'sort', 'limit']) query[key] = () => query;
    query.skip = async () => meals;
    return query;
  });
  const count = t.mock.method(Meal, 'countDocuments', async () => meals.length);
  const res = await call(handler('get', '/my-meals'), { query: { type: 'breakfast' } });
  assert.deepEqual(res.body.data, meals);
  const expected = { createdBy: user.id, type: 'breakfast' };
  assert.deepEqual(find.mock.calls[0].arguments[0], expected);
  assert.deepEqual(count.mock.calls[0].arguments[0], expected);
});

const food = { foodName: '  Fixture oats  ', nutrients: { calories: 125, protein: 0 }, mealType: 'breakfast' };
const modelResult = (filter, update) => ({
  ...filter,
  totalNutrients: { calories: update.$inc?.['totalNutrients.calories'] ?? 0 },
  targetNutrients: { calories: update.$set?.['targetNutrients.calories'] ?? 2000 }
});

test('logging food atomically appends an entry and increments only its nutrients', async (t) => {
  t.mock.method(DailyIntake, 'findOne', async () => null);
  t.mock.method(DailyIntake.prototype, 'save', async () => {});
  const write = t.mock.method(DailyIntake.collection, 'findOneAndUpdate', async (filter, update) => modelResult(filter, update));
  const res = await call(addFoodToDailyIntake, { body: food });
  assert.equal(res.code, 200);
  assert.equal(res.body.data.dailyIntake.totalNutrients.calories, 125);
  assert.equal(write.mock.callCount(), 1);
  const [filter, update, options] = write.mock.calls[0].arguments;
  assert.equal(String(filter.userId), user.id);
  assert.equal(filter.date.getHours(), 0);
  assert.equal(filter.date.getMinutes(), 0);
  assert.equal(options.upsert, true);
  assert.equal(options.returnDocument, 'after');
  assert.equal(update.$push.consumedFoods.foodName, 'Fixture oats');
  assert.equal(update.$push.consumedFoods.nutrients.protein, 0);
  assert.equal(update.$inc['totalNutrients.calories'], 125);
  assert.equal(update.$inc['totalNutrients.protein'], 0);
  assert.equal(update.$setOnInsert['targetNutrients.calories'], 2000);
  assert.equal(update.$setOnInsert.totalNutrients, undefined);
});

test('a duplicate day upsert retries once as a plain update', async (t) => {
  t.mock.method(DailyIntake, 'findOne', async () => null);
  t.mock.method(DailyIntake.prototype, 'save', async () => {});
  const write = t.mock.method(DailyIntake.collection, 'findOneAndUpdate', async (filter, update, options) => {
    if (options.upsert) throw Object.assign(new Error('fixture day already created'), { code: 11000 });
    return modelResult(filter, update);
  });
  const res = await call(updateTargetNutrients, { body: { calories: 2200 } });
  assert.equal(res.code, 200);
  assert.equal(res.body.data.targetNutrients.calories, 2200);
  assert.deepEqual(write.mock.calls.map(call => call.arguments[2].upsert), [true, false]);
  assert.deepEqual(write.mock.calls[0].arguments[0], write.mock.calls[1].arguments[0]);
  assert.equal(write.mock.calls[1].arguments[1].$inc, undefined);
});

test('an incomplete food entry is rejected without needing a database', async () => {
  const res = await call(addFoodToDailyIntake, { body: { foodName: 'Fixture oats' } });
  assert.equal(res.code, 400);
});

test('food calories require a number instead of a form string', async () => {
  const res = await call(addFoodToDailyIntake, { body: { ...food, nutrients: { calories: '125' } } });
  assert.equal(res.code, 400);
});

test('the day upsert has a matching unique index', () => {
  assert.ok(DailyIntake.schema.indexes().some(([keys, opts]) =>
    keys.userId === 1 && keys.date === 1 && opts.unique));
  assert.equal(Meal.schema.path('createdBy')?.instance, 'ObjectId');
  assert.equal(mongoose.connection.readyState, 0);
});
