import express from 'express';
import asyncHandler from 'express-async-handler';
import AppError from '../utils/appError.js';
import { cleanText, isObject } from './profile.js';
import { workouts } from './workout-store.js';

const categories = ['strength', 'cardio', 'flexibility', 'balance', 'sports'];
const types = ['strength', 'cardio', 'flexibility', 'hiit', 'yoga', 'pilates', 'sports', 'mixed'];
const levels = ['beginner', 'intermediate', 'advanced'];
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const invalid = field => new AppError(`Invalid ${field}`, 400);
const found = (data, name) => {
  if (!data) throw new AppError(`${name} not found`, 404);
  return data;
};
const id = (value, name) => uuid.test(value) ? value : found(null, name);
const object = (input, field) => {
  if (!isObject(input)) throw invalid(field);
  return input;
};
const list = (value, field, max = 100) => {
  if (!Array.isArray(value) || value.length > max) throw invalid(field);
  return value;
};
const text = (value, field, max, allowEmpty = false) => {
  const trimmed = cleanText(value);
  if (typeof value !== 'string' || value.includes('\0') || (!trimmed && !allowEmpty) || trimmed.length > max) throw invalid(field);
  return trimmed;
};
const strings = (value, field, max = 50, length = 100) => list(value, field, max).map(item => text(item, field, length));
const choice = (value, field, choices) => {
  if (!choices.includes(value)) throw invalid(field);
  return value;
};
const number = (value, field, min, max = Number.MAX_SAFE_INTEGER) => {
  if (!Number.isFinite(value) || value < min || value > max) throw invalid(field);
  return value;
};
const bool = (value, field) => {
  if (typeof value !== 'boolean') throw invalid(field);
  return value;
};

const fields = (input, validators) => Object.fromEntries(Object.entries(validators)
  .filter(([key]) => Object.hasOwn(input, key)).map(([key, validate]) => [key, validate(input[key], key)]));

function exerciseInput(raw) {
  const input = object(raw, 'exercise');
  return {
    name: text(input.name, 'name', 200), category: choice(input.category, 'category', categories),
    difficulty: choice(input.difficulty ?? 'beginner', 'difficulty', levels),
    muscleGroups: strings(input.muscleGroups ?? [], 'muscleGroups'), equipment: strings(input.equipment ?? [], 'equipment'),
    details: fields(input, {
      description: (value, key) => text(value, key, 4000, true),
      instructions: (value, key) => strings(value, key, 50, 2000),
      imageUrl: (value, key) => text(value, key, 2000, true),
      videoUrl: (value, key) => text(value, key, 2000, true),
      estimatedDuration: (value, key) => number(value, key, 1),
    }),
  };
}

function entryInput(raw) {
  const input = object(raw, 'workout exercise');
  return {
    sets: number(input.sets ?? 3, 'sets', 1), reps: number(input.reps ?? 10, 'reps', 1),
    rest: number(input.rest ?? 60, 'rest', 0),
    ...fields(input, {
      duration: (value, key) => number(value, key, 1), weight: (value, key) => number(value, key, 0),
      notes: (value, key) => text(value, key, 2000, true),
    }),
  };
}

function workoutInput(raw, patch = false) {
  const input = object(raw, 'workout');
  const parsed = fields(input, {
    title: (value, key) => text(value, key, 100), description: (value, key) => text(value, key, 500, true),
    type: (value, key) => choice(value, key, types), difficulty: (value, key) => choice(value, key, levels),
    duration: (value, key) => number(value, key, 5, 300), tags: strings, isPublic: bool, isTemplate: bool,
    completedCount: (value, key) => {
      if (!Number.isInteger(value)) throw invalid(key);
      return number(value, key, 0, 2147483647);
    },
    exercises: (value, key) => list(value, key).map(entry => {
      const details = entryInput(entry);
      if (typeof entry.exercise !== 'string' || !uuid.test(entry.exercise)) throw invalid('exercise ID');
      return { ...details, exercise: entry.exercise };
    }),
  });
  const details = fields(input, {
    caloriesBurned: (value, key) => number(value, key, 0), imageUrl: (value, key) => text(value, key, 2000, true),
  });
  if (patch) return { ...parsed, details };
  for (const field of ['title', 'type', 'difficulty', 'duration']) if (parsed[field] === undefined) throw invalid(field);
  return { tags: [], exercises: [], isPublic: false, isTemplate: false, completedCount: 0, ...parsed, details };
}

function pageParams(query, defaultLimit) {
  const read = (key, fallback, ceiling) => {
    if (query[key] === undefined) return fallback;
    const value = query[key];
    if (typeof value !== 'string' || !/^\d{1,9}$/.test(value) || Number(value) < 1) throw invalid(key);
    return Math.min(Number(value), ceiling);
  };
  return { page: read('page', 1, 999999999), limit: read('limit', defaultLimit, 50) };
}
const filter = (query, key) => query[key] === undefined ? null : text(query[key], key, 200, true) || null;
const groupFilter = (query, key) => filter(query, key)?.split(',').map(item => item.trim()) ?? null;

export function workoutRouter(db, { protect, authenticatedUser }) {
  const router = express.Router();
  const store = workouts(db);
  const response = (res, data, status = 200, message) => res.status(status).json({ success: true, ...(message && { message }), data });

  router.get('/', asyncHandler(async (req, res) => {
    const search = filter(req.query, 'search');
    res.json({ success: true, ...await store.list({ ...pageParams(req.query, 10),
      type: filter(req.query, 'type'), difficulty: filter(req.query, 'difficulty'), search: search?.length >= 3 ? search : null }) });
  }));
  router.get('/exercises', asyncHandler(async (req, res) => {
    res.json({ success: true, ...await store.listExercises({ ...pageParams(req.query, 20), category: filter(req.query, 'category'),
      difficulty: filter(req.query, 'difficulty'), search: filter(req.query, 'search'),
      equipment: groupFilter(req.query, 'equipment'), muscleGroups: groupFilter(req.query, 'muscleGroups') }) });
  }));
  router.get('/exercises/:id', asyncHandler(async (req, res) => {
    response(res, found(await store.getExercise(id(req.params.id, 'Exercise')), 'Exercise'));
  }));
  router.post('/exercises', protect, asyncHandler(async (req, res) => {
    response(res, await store.createExercise(exerciseInput(req.body)), 201, 'Exercise created successfully');
  }));
  router.get('/my/workouts', protect, asyncHandler(async (req, res) => {
    const data = await store.mine(req.user.id);
    res.json({ success: true, count: data.length, data });
  }));
  router.get('/:id', asyncHandler(async (req, res) => {
    const workoutId = id(req.params.id, 'Workout');
    response(res, found(await store.get(workoutId, (await authenticatedUser(req))?.id), 'Workout'));
  }));
  router.post('/', protect, asyncHandler(async (req, res) => {
    response(res, await store.create(req.user.id, workoutInput(req.body)), 201, 'Workout created successfully');
  }));
  router.put('/:id', protect, asyncHandler(async (req, res) => {
    response(res, found(await store.update(id(req.params.id, 'Workout'), req.user.id, workoutInput(req.body, true)), 'Workout'),
      200, 'Workout updated successfully');
  }));
  router.delete('/:id', protect, asyncHandler(async (req, res) => {
    found(await store.delete(id(req.params.id, 'Workout'), req.user.id), 'Workout');
    res.json({ success: true, message: 'Workout deleted successfully' });
  }));
  router.post('/:id/rate', protect, asyncHandler(async (req, res) => {
    response(res, found(await store.rate(id(req.params.id, 'Workout'), req.user.id, number(req.body?.rating, 'rating', 1, 5)),
      'Workout'), 200, 'Rating added successfully');
  }));
  router.post('/ai-generate', protect, asyncHandler(async (req, res) => {
    const preferences = object(req.body?.userPreferences, 'userPreferences');
    const experience = text(preferences.experience, 'experience', 20);
    const difficulty = choice(experience.toLowerCase(), 'experience', levels);
    const goals = strings(preferences.goals, 'goals', 20);
    const workout = workoutInput({ title: `AI Generated Workout - ${new Date().toLocaleDateString()}`,
      description: `AI-generated workout based on your preferences: ${goals.join(', ')}`,
      type: 'mixed', difficulty, duration: 45, isTemplate: true, tags: ['ai-generated', ...goals, experience] });
    const entries = list(req.body?.aiWorkoutData?.exercises ?? [], 'AI exercises').map(raw => {
      const exercise = object(raw, 'AI exercise');
      const name = text(exercise.name, 'name', 200);
      return { ...entryInput(exercise), catalog: exerciseInput({
        ...exercise, name, description: exercise.description || `${name} exercise`, category: 'strength', difficulty,
        muscleGroups: exercise.muscleGroups ?? ['full-body'], equipment: exercise.equipment ?? ['bodyweight'],
        instructions: exercise.instructions ?? [`Perform ${name}`], estimatedDuration: 5,
      }) };
    });
    response(res, { workout: await store.createTemplate(req.user.id, workout, entries), exercisesCount: entries.length },
      201, 'AI workout generated and saved successfully');
  }));
  return router;
}
