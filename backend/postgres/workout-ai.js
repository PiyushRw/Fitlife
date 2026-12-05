import asyncHandler from 'express-async-handler';
import AppError from '../utils/appError.js';
import { cleanText, isObject } from './profile.js';

const imageLimit = 5 * 1024 * 1024;
const invalidImage = () => new AppError('Choose a JPEG, PNG or WebP workout photo up to 5 MB', 400);
const invalidResult = () => new AppError('AI returned an incomplete workout result', 502);
const text = input => cleanText(input).slice(0, 200);
const list = input => Array.isArray(input) ? input.slice(0, 20).map(text).filter(Boolean) : [];
const send = (res, data) => res.json({ success: true, data });

export function addWorkoutAIRoutes(assistant, generate) {
  assistant.post('/public/workout-photo', asyncHandler(async (req, res) => {
    const data = req.body?.imageBase64;
    if (typeof data !== 'string' || data.length > Math.ceil(imageLimit / 3) * 4 ||
        data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw invalidImage();
    const bytes = Buffer.from(data, 'base64');
    const mimeType = bytes.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'image/jpeg'
      : bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'image/png'
        : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : null;
    if (!mimeType || bytes.length > imageLimit) throw invalidImage();
    const result = await generate({ json: true, image: { mimeType, data }, prompt: 'Identify the exercise visible in this photo, if any. A single photo cannot establish safety or diagnose injury. Return JSON with exerciseIdentified and formAnalysis (strings), targetMuscles, improvements and safetyTips (arrays of strings), and overallRating (string). If no exercise is visible, say so instead of guessing.' });
    if (!text(result?.exerciseIdentified) || !text(result?.formAnalysis)) throw invalidResult();
    send(res, { exerciseIdentified: text(result.exerciseIdentified), formAnalysis: cleanText(result.formAnalysis).slice(0, 2000),
      targetMuscles: list(result.targetMuscles), improvements: list(result.improvements), safetyTips: list(result.safetyTips), overallRating: text(result.overallRating) });
  }));

  assistant.post('/public/workout-plan', asyncHandler(async (req, res) => {
    const { goals, experience, equipment, bodyParts, timeAvailable, frequency } = req.body ?? {};
    const preferences = { goals: list(goals), experience: text(experience), equipment: list(equipment),
      bodyParts: list(bodyParts), timeAvailable: text(timeAvailable), frequency: text(frequency) };
    const result = await generate({ json: true, prompt: `Create a personalized workout for these preferences: ${JSON.stringify(preferences)}. Return JSON {workoutPlan:{overview:{duration,difficulty,estimatedCalories},exercises:[{name,targetMuscles,sets,reps,restTime,instructions,tips,videoKeywords}]}}. Use an array of strings for targetMuscles, an integer for sets, and strings for other fields.` });
    if (!isObject(result?.workoutPlan?.overview) || !validExercises(result.workoutPlan.exercises)) throw invalidResult();
    send(res, { workoutPlan: { overview: result.workoutPlan.overview, exercises: result.workoutPlan.exercises } });
  }));

  assistant.post('/public/exercise-recommendations', asyncHandler(async (req, res) => {
    const muscleGroup = text(req.body?.muscleGroup);
    if (!muscleGroup) throw new AppError('Please provide a muscle group', 400);
    const preferences = { muscleGroup, equipment: list(req.body.equipment), experience: text(req.body.experience) };
    const result = await generate({ json: true, prompt: `Recommend 5–8 exercises for these preferences: ${JSON.stringify(preferences)}. Return JSON with exercises, each with name, difficulty (1–5), equipment, primaryMuscles, secondaryMuscles, instructions, commonMistakes, videoSearchKeywords and setsRepsRecommendation. Equipment, muscles and mistakes are arrays of strings.` });
    if (!validExercises(result?.exercises)) throw invalidResult();
    send(res, { muscleGroup, exercises: result.exercises });
  }));
}

const validExercises = entries => Array.isArray(entries) && entries.length > 0 && entries.length <= 20 &&
  entries.every(entry => text(entry?.name) && text(entry?.instructions));
