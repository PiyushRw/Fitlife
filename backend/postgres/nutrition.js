import { randomUUID } from 'node:crypto';
import express from 'express';
import asyncHandler from 'express-async-handler';
import AppError from '../utils/appError.js';
import { cleanText, isObject } from './profile.js';
import { analyzeFoodImage } from './food-analysis.js';
import { nutritionStore } from './nutrition-store.js';

const categories = ['protein', 'carbohydrates', 'fats', 'vegetables', 'fruits', 'dairy', 'grains', 'nuts-seeds', 'beverages', 'supplements'];
const goals = ['weight-loss', 'weight-gain', 'maintenance', 'muscle-gain', 'performance', 'health'];
const restrictions = ['vegetarian', 'vegan', 'gluten-free', 'dairy-free', 'nut-free', 'low-sodium', 'low-carb', 'keto', 'paleo'];
const mealTypes = ['breakfast', 'lunch', 'dinner', 'snack'];
const units = ['g', 'ml', 'cup', 'tbsp', 'tsp', 'piece', 'slice'];
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const macroDefaults = { protein: 30, carbohydrates: 40, fats: 30 };
const targetDefaults = { calories: 2000, protein: 150, carbohydrates: 250, fats: 65 };
const targetKeys = Object.keys(targetDefaults);
const nutrientKeys = [...targetKeys, 'fiber', 'sugar', 'sodium'];
const zeroAmounts = Object.fromEntries(nutrientKeys.map(key => [key, 0]));
const invalid = field => new AppError(`Invalid ${field}`, 400);
const planNotFound = () => new AppError('Nutrition plan not found', 404);

function text(value, field, max, allowEmpty = false) {
  const cleaned = cleanText(value);
  if (typeof value !== 'string' || value.includes('\0') || (!allowEmpty && !cleaned) || cleaned.length > max) throw invalid(field);
  return cleaned;
}
function choice(value, field, options) {
  if (!options.includes(value)) throw invalid(field);
  return value;
}
function number(value, field, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isFinite(value) || value < min || value > max) throw invalid(field);
  return value;
}
function integer(value, field, min, max) {
  if (!Number.isInteger(value)) throw invalid(field);
  return number(value, field, min, max);
}
function list(value, field, max) {
  if (!Array.isArray(value) || value.length > max) throw invalid(field);
  return value;
}
function pageParams(query, defaultLimit) {
  const read = (key, fallback, max) => {
    const value = query[key];
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || !/^\d{1,9}$/.test(value) || Number(value) < 1) throw invalid(key);
    return Math.min(Number(value), max);
  };
  return { page: read('page', 1, 999999999), limit: read('limit', defaultLimit, 50) };
}
const filter = (query, key) => query[key] === undefined ? null : text(query[key], key, 200, true) || null;

function planInput(input, ai) {
  if (!isObject(input)) throw invalid('nutrition plan');
  const { title, description, goal, targetCalories, macroSplit = macroDefaults } = input;
  if (!isObject(macroSplit)) throw invalid('macroSplit');
  const days = new Set();
  const meals = ai ? [] : list(input.meals ?? [], 'meals', 7).map(group => {
    const day = integer(group?.day, 'meal day', 1, 7);
    if (days.has(day)) throw invalid('duplicate meal day');
    days.add(day);
    return { day, meals: list(group.meals ?? [], 'meal references', 100).map(id => {
      if (typeof id !== 'string' || !uuid.test(id)) throw invalid('meal ID');
      return id;
    }) };
  });
  return {
    title: text(title, 'title', 100), description: description == null ? null : text(description, 'description', 500, true),
    goal: choice(goal, 'goal', goals), targetCalories: number(targetCalories, 'targetCalories', 800, 5000),
    macroSplit: Object.fromEntries(Object.entries(macroDefaults).map(([key, fallback]) =>
      [key, number(Object.hasOwn(macroSplit, key) ? macroSplit[key] : fallback, key, 0, 100)])),
    restrictions: list(input.restrictions ?? [], 'restrictions', 50).map(value => choice(value, 'restriction', restrictions)),
    isPublic: !ai && input.isPublic === true, daysCount: ai ? 7 : integer(input.daysCount ?? 7, 'daysCount', 1, 30), meals,
  };
}

function amounts(values) {
  if (!isObject(values)) throw invalid('nutrients');
  number(values.calories, 'calories');
  return Object.fromEntries(nutrientKeys.map(key => [key, Object.hasOwn(values, key) ? number(values[key], key) : 0]));
}

function foodInput(input) {
  if (!isObject(input) || !isObject(input.servingSize)) throw invalid('food or serving size');
  const { name, category, servingSize, nutrients, description, imageUrl } = input;
  return {
    name: text(name, 'name', 200), category: choice(category, 'category', categories), nutrients: amounts(nutrients),
    servingSize: { amount: number(servingSize.amount, 'serving amount'), unit: choice(servingSize.unit, 'serving unit', units) },
    details: {
      ...(description != null && { description: text(description, 'description', 2000, true) }),
      ...(imageUrl != null && { imageUrl: text(imageUrl, 'imageUrl', 2000, true) }),
    },
  };
}

// Match the legacy app's local calendar day, independent of the DB session timezone.
function localDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(value => String(value).padStart(2, '0')).join('-');
}
function intakeSummary(row) {
  const totalNutrients = { ...zeroAmounts, ...row?.totalNutrients };
  const targetNutrients = { ...targetDefaults, ...row?.targetNutrients };
  return { totalNutrients, targetNutrients,
    progress: Object.fromEntries(targetKeys.map(key => [key, totalNutrients[key] / targetNutrients[key] * 100])),
    remaining: Object.fromEntries(targetKeys.map(key => [key, Math.max(0, targetNutrients[key] - totalNutrients[key])])),
  };
}

function analysisInput(raw, input) {
  if (!isObject(raw) || typeof raw.isFood !== 'boolean') throw new AppError('Failed to analyze food image', 502);
  if (!raw.isFood) throw new AppError("This doesn't seem to be a food image. Please upload a clear image of food items for nutritional analysis.", 400);
  const category = input.category || raw.category;
  let nutrients;
  try { nutrients = amounts(raw); }
  catch { throw new AppError('Failed to analyze food image', 502); }
  const name = cleanText(raw.foodName).slice(0, 200) || cleanText(input.foodName) || 'Analyzed Food';
  const description = cleanText(raw.description).slice(0, 2000) || cleanText(input.description) || 'Food item analyzed from image';
  const food = foodInput({ name, description, category: categories.includes(category) ? category : 'protein',
    nutrients, servingSize: { amount: 100, unit: 'g' } });
  const confidence = (typeof raw.confidence === 'string' && raw.confidence.slice(0, 50)) ||
    (Number.isFinite(raw.confidence) ? raw.confidence : 'N/A');
  return { food, analysis: { isFood: true, foodName: food.name, description: food.details.description,
    category: food.category, ...food.nutrients, confidence } };
}

export function nutritionRouter(db, { protect, authenticatedUser, analyzeFood = analyzeFoodImage }) {
  const router = express.Router();
  const store = nutritionStore(db);
  const reply = (res, data, status = 200, message) => res.status(status).json({ success: true, data, ...(message && { message }) });
  const sendPage = (res, page) => res.json({ success: true, ...page });
  const planId = req => {
    if (!uuid.test(req.params.id)) throw planNotFound();
    return req.params.id;
  };
  router.get('/plans', asyncHandler(async (req, res) => {
    sendPage(res, await store.listPlans({ ...pageParams(req.query, 10), goal: filter(req.query, 'goal'), search: filter(req.query, 'search') }));
  }));
  router.get('/plans/:id', asyncHandler(async (req, res) => {
    const id = planId(req);
    const data = await store.getPlan(id, (await authenticatedUser(req))?.id);
    if (!data) throw planNotFound();
    reply(res, data);
  }));
  const createPlan = (ai, message) => asyncHandler(async (req, res) => {
    reply(res, await store.createPlan(req.user.id, planInput(req.body, ai)), 201, message);
  });
  router.post('/plans', protect, createPlan(false, 'Nutrition plan created successfully'));
  router.post('/save-ai-plan', protect, createPlan(true, 'AI nutrition plan saved successfully'));
  router.delete('/plans/:id', protect, asyncHandler(async (req, res) => {
    if (!await store.deletePlan(planId(req), req.user.id)) throw planNotFound();
    res.json({ success: true, message: 'Nutrition plan deleted successfully' });
  }));
  const myPlans = aiOnly => asyncHandler(async (req, res) => {
    const data = await store.myPlans(req.user.id, aiOnly);
    sendPage(res, { count: data.length, data });
  });
  router.get('/my-plans', protect, myPlans(false));
  router.get('/ai-plans', protect, myPlans(true));
  router.get('/latest-ai-plan', protect, asyncHandler(async (req, res) => {
    const data = await store.latestPlan(req.user.id);
    reply(res, data ?? null, 200, data ? undefined : 'No nutrition plan found');
  }));
  router.get('/plan-history', protect, asyncHandler(async (req, res) => {
    sendPage(res, await store.planHistory(req.user.id, pageParams(req.query, 10)));
  }));
  const foods = owned => asyncHandler(async (req, res) => {
    sendPage(res, await store.listFoods(owned ? req.user.id : null, { ...pageParams(req.query, 20),
      category: filter(req.query, 'category'), search: filter(req.query, 'search') }));
  });
  router.get('/foods', foods(false));
  router.get('/my-foods', protect, foods(true));
  router.post('/foods', protect, asyncHandler(async (req, res) => {
    reply(res, await store.createFood(req.user.id, foodInput(req.body)), 201, 'Food item created successfully');
  }));
  router.get('/my-meals', protect, asyncHandler(async (req, res) => {
    sendPage(res, await store.myMeals(req.user.id, { ...pageParams(req.query, 20),
      type: filter(req.query, 'type'), search: filter(req.query, 'search') }));
  }));
  router.post('/analyze-food', protect, asyncHandler(async (req, res) => {
    const image = req.body?.imageBase64;
    if (typeof image !== 'string' || !image || image.length > 8_000_000 || image.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) {
      throw new AppError('Please provide an image for analysis', 400);
    }
    let raw;
    try { raw = await analyzeFood(image); }
    catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('Failed to analyze food image', 502);
    }
    const { food, analysis } = analysisInput(raw, req.body);
    const { _id: id, name, category, nutrients } = await store.createFood(req.user.id, food);
    reply(res, { analysis, foodItem: { id, name, category, nutrients, confidence: analysis.confidence } },
      201, 'Food analysis completed and saved to database');
  }));
  router.get('/daily-intake/today', protect, asyncHandler(async (req, res) => {
    const row = await store.getIntake(req.user.id, localDay());
    reply(res, { ...intakeSummary(row), consumedFoods: row?.consumedFoods ?? [] });
  }));
  router.post('/daily-intake/add-food', protect, asyncHandler(async (req, res) => {
    const { foodName, nutrients, mealType = 'snack' } = req.body ?? {};
    const now = new Date();
    const entry = { _id: randomUUID(), foodName: text(foodName, 'food name', 200), nutrients: amounts(nutrients),
      mealType: choice(mealType, 'meal type', mealTypes), consumedAt: now.toISOString() };
    const row = await store.addFood(req.user.id, localDay(now), entry);
    reply(res, { dailyIntake: intakeSummary(row) }, 200, 'Food added to daily intake successfully');
  }));
  router.put('/daily-intake/targets', protect, asyncHandler(async (req, res) => {
    const provided = targetKeys.filter(key => Object.hasOwn(req.body ?? {}, key));
    if (!provided.length || provided.some(key => req.body[key] === 0)) throw invalid('nutrient targets');
    const patch = Object.fromEntries(provided.map(key => [key, number(req.body[key], key)]));
    const { targetNutrients, progress, remaining } = intakeSummary(await store.updateTargets(req.user.id, localDay(), patch, targetDefaults));
    reply(res, { targetNutrients, progress, remaining }, 200, 'Target nutrients updated successfully');
  }));
  return router;
}
