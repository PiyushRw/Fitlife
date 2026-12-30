import AppError from '../utils/appError.js';
import { cleanText, isObject } from './profile.js';

const goals = ['weight-loss', 'weight-gain', 'maintenance', 'muscle-gain', 'performance', 'health'];
const restrictionsList = ['vegetarian', 'vegan', 'gluten-free', 'dairy-free', 'nut-free', 'low-sodium', 'low-carb', 'keto', 'paleo'];
const slots = ['breakfast', 'lunch', 'dinner', 'snack', 'snack1', 'snack2'];
const unitAliases = new Map(Object.entries({ cups: 'cup', grams: 'g', pieces: 'piece', slices: 'slice', medium: 'piece', large: 'piece', small: 'piece', tablespoon: 'tbsp', tablespoons: 'tbsp', teaspoon: 'tsp', teaspoons: 'tsp' }));
const units = ['g', 'ml', 'cup', 'tbsp', 'tsp', 'piece', 'slice'];
const validNumber = (value, min = 0, max = 100000) => Number.isFinite(value) && value >= min && value <= max;
const number = value => typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
const invalidPlan = () => { throw new AppError('AI returned an incomplete nutrition recommendation', 502); };
const one = async (db, sql, params) => (await db.query(sql, params)).rows[0];

function normalizePlan(raw, { daysCount, mealCount, targetCalories, goal }) {
  const macroSplit = Object.fromEntries(['protein', 'carbohydrates', 'fats'].map(key => [key, raw?.macroSplit?.[key]]));
  if (!Object.values(macroSplit).every(value => validNumber(value, 0, 100)) || !isObject(raw?.dailyPlans)) invalidPlan();
  const dailyPlans = {};
  if (Object.keys(raw.dailyPlans).length !== daysCount) invalidPlan();
  for (let day = 1; day <= daysCount; day++) {
    const dayPlan = raw.dailyPlans[`day${day}`];
    if (!isObject(dayPlan) || Object.keys(dayPlan).length !== mealCount) invalidPlan();
    const entries = slots.filter(slot => Object.hasOwn(dayPlan, slot));
    if (entries.length !== mealCount) invalidPlan();
    dailyPlans[`day${day}`] = Object.fromEntries(entries.map(slot => {
      const meal = dayPlan[slot];
      const name = cleanText(meal?.name);
      if (!name || name.length > 200 || !Array.isArray(meal.foods) || !meal.foods.length || meal.foods.length > 20) invalidPlan();
      const foods = meal.foods.map(food => {
        const name = cleanText(food?.name);
        const { quantity, calories } = food ?? {};
        const rawUnit = cleanText(food?.unit).toLowerCase();
        const unit = unitAliases.get(rawUnit) ?? rawUnit;
        if (!name || name.length > 200 || !units.includes(unit) || !validNumber(quantity, Number.MIN_VALUE) || !validNumber(calories)) invalidPlan();
        return { name, quantity, unit, calories };
      });
      const totalCalories = meal.totalCalories ?? foods.reduce((sum, food) => sum + food.calories, 0);
      const { protein = 0, carbs = 0, fats = 0 } = meal;
      if (![totalCalories, protein, carbs, fats].every(value => validNumber(value))) invalidPlan();
      return [slot, { name, foods, totalCalories, protein, carbs, fats, instructions: cleanText(meal.instructions).slice(0, 2000) }];
    }));
  }
  return { goal, targetCalories, macroSplit, dailyPlans };
}

export async function recommendNutrition(db, generate, user, input) {
  const { goal, dietaryRestrictions = [] } = input;
  const targetCalories = number(input.targetCalories);
  const mealCount = number(input.mealCount);
  const daysCount = number(input.selectedDays ?? 7);
  if (!goal || !input.targetCalories || !input.mealCount) throw new AppError('Please provide required fields: goal, targetCalories, mealCount', 400);
  if (!goals.includes(goal)) throw new AppError(`Invalid goal. Must be one of: ${goals.join(', ')}`, 400);
  if (!validNumber(targetCalories, 800, 5000) || !Number.isInteger(daysCount) || daysCount < 1 || daysCount > 7 ||
      !Number.isInteger(mealCount) || mealCount < 1 || mealCount > 5 || !Array.isArray(dietaryRestrictions)) {
    throw new AppError('Invalid calorie target, day count, meal count or dietary restrictions', 400);
  }
  const restrictions = dietaryRestrictions.filter(value => restrictionsList.includes(value));
  const raw = await generate({ json: true, maxOutputTokens: 16384, prompt: `Create a general nutrition plan for ${goal} with ${targetCalories} calories per day. Dietary restrictions: ${restrictions.join(', ') || 'none'}. Use varied meals that respect these restrictions. Return JSON with macroSplit (numeric protein, carbohydrates, fats percentages), and dailyPlans with exactly day1 through day${daysCount}. Each day has exactly ${mealCount} meals using these keys: ${['breakfast', 'lunch', 'dinner', 'snack1', 'snack2'].slice(0, mealCount).join(', ')}. Each meal has name, totalCalories, protein, carbs, fats, concise instructions, and a foods array of objects with name, numeric quantity, numeric calories per serving, and unit (g, ml, cup, tbsp, tsp, piece, slice).` });
  const recommendation = normalizePlan(raw, { daysCount, mealCount, targetCalories, goal });
  const userId = user.id;
  const { nutritionPlanId, createdMeals } = await db.transaction(async client => {
    const { id } = await one(client, `INSERT INTO fitlife.nutrition_plans
      (user_id, title, description, goal, target_calories, macro_split, restrictions, days_count)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, [userId, `AI Nutrition Plan - ${goal}`,
      `AI-generated nutrition plan for ${goal} goal with ${targetCalories} calories. ${daysCount} days with diverse meals.`,
      goal, targetCalories, recommendation.macroSplit, restrictions, daysCount]);
    const createdMeals = [];
    const knownFoods = new Map();
    for (const [dayKey, meals] of Object.entries(recommendation.dailyPlans)) {
      const day = Number(dayKey.slice(3));
      let position = 0;
      for (const [slot, meal] of Object.entries(meals)) {
        const type = slot.startsWith('snack') ? 'snack' : slot;
        const { id: mealId } = await one(client, `INSERT INTO fitlife.meals
          (user_id, name, type, total_nutrients, details) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [userId, meal.name, type, { calories: meal.totalCalories, protein: meal.protein, carbohydrates: meal.carbs, fats: meal.fats },
          { notes: `AI-generated ${slot} for ${goal} goal - ${dayKey}`, preparationTime: 15, cookingTime: 20, difficulty: 'easy', tags: [goal, slot, 'ai-generated', dayKey] }]);
        const refs = [];
        for (const [foodPosition, food] of meal.foods.entries()) {
          const key = food.name.toLowerCase();
          let foodId = knownFoods.get(key);
          if (!foodId) {
            const row = await one(client, `SELECT id FROM fitlife.food_items WHERE user_id = $1 AND lower(name) = lower($2)
              ORDER BY created_at, id LIMIT 1`, [userId, food.name]) ?? await one(client, `INSERT INTO fitlife.food_items
              (user_id, name, category, nutrients, serving_size, details) VALUES ($1,$2,'protein',$3,$4,$5) RETURNING id`,
            [userId, food.name, { calories: food.calories, protein: 0, carbohydrates: 0, fats: 0, fiber: 0, sugar: 0, sodium: 0 },
              { amount: food.quantity, unit: food.unit }, { description: 'Food item from AI nutrition plan' }]);
            foodId = row.id;
            knownFoods.set(key, foodId);
          }
          refs.push({ food_id: foodId, position: foodPosition, quantity: food.quantity, unit: food.unit });
        }
        await client.query(`INSERT INTO fitlife.meal_foods (meal_id, position, food_id, quantity, unit)
          SELECT $1, position, food_id, quantity, unit FROM jsonb_to_recordset($2::jsonb)
          AS f(position integer, food_id uuid, quantity double precision, unit text)`, [mealId, JSON.stringify(refs)]);
        await client.query(`INSERT INTO fitlife.nutrition_plan_meals (plan_id, meal_id, user_id, day, position)
          VALUES ($1,$2,$3,$4,$5)`, [id, mealId, userId, day, position++]);
        createdMeals.push({ id: mealId, name: meal.name, type, totalCalories: meal.totalCalories });
      }
    }
    await client.query(`INSERT INTO fitlife.chats (user_id, type, content, metadata)
      VALUES ($1,'nutrition-recommendation',$2,$3)`, [userId, recommendation, { goal, nutritionPlanId: id }]);
    return { nutritionPlanId: id, createdMeals };
  });
  return { recommendation, userProfile: { weight: user.weight, height: user.height, fitnessGoals: user.fitnessGoals },
    nutritionPlanId, createdMeals, mealsCount: createdMeals.length, daysCount };
}
