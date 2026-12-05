import { Router } from 'express';
import asyncHandler from 'express-async-handler';
import AppError from '../utils/appError.js';
import { cleanText } from './profile.js';
import { aiGenerator } from './gemini.js';
import { recommendNutrition } from './assistant-nutrition.js';
import { addWorkoutAIRoutes } from './workout-ai.js';

const fields = 'id AS "_id", user_id AS "userId", type, content, metadata, created_at AS "createdAt", updated_at AS "updatedAt"';
const profile = ({ fitnessLevel, fitnessGoals, preferences }) => ({ fitnessLevel, fitnessGoals, preferences });
const send = (res, status, message, data) => res.status(status).json({ success: true, message, data });

export async function saveChat(db, userId, type, content, metadata) {
  const { rows: [chat] } = await db.query(`INSERT INTO fitlife.chats (user_id, type, content, metadata)
    VALUES ($1,$2,$3,$4) RETURNING id`, [userId, type, content, metadata]);
  return chat.id;
}

function legacyAdvice() {
  return {
    answer: 'Based on your fitness level and goals, I recommend focusing on consistency over intensity. Start with 3-4 workouts per week and gradually increase as you build strength and endurance.',
    tips: ['Stay hydrated throughout your workouts', 'Listen to your body and rest when needed', 'Focus on proper form over heavy weights', 'Include warm-up and cool-down in your routine'],
    relatedTopics: ['Proper form techniques', 'Recovery strategies', 'Progressive overload', 'Nutrition timing'],
  };
}

export function assistantRouters(db, { protect, generateAI }) {
  const assistant = Router();
  const fitness = Router();
  const generate = aiGenerator(generateAI);
  addWorkoutAIRoutes(assistant, generate);
  const advice = ({ save = false, fixed = false } = {}) => asyncHandler(async (req, res) => {
    const question = cleanText(req.body?.question);
    if (!question) throw new AppError('Please provide a question', 400);
    if (question.length > 4000) throw new AppError('Question cannot exceed 4000 characters', 400);
    const context = req.body?.context;
    const history = Array.isArray(context?.history) ? context.history.slice(-6).flatMap(message => {
      if (!['user', 'ai'].includes(message?.sender) || typeof message.content !== 'string') return [];
      return [{ sender: message.sender, content: message.content.slice(0, 1000) }];
    }) : [];
    const result = fixed ? legacyAdvice() : { answer: await generate({
      prompt: `Give brief, general fitness advice. Do not diagnose medical conditions; suggest professional care when appropriate. Recent conversation: ${JSON.stringify(history)}\nQuestion: ${question}`,
    }) };
    if (!cleanText(result.answer)) throw new AppError('AI generation is unavailable', 502);
    const data = { advice: { question, ...result } };
    if (fixed) data.userProfile = profile(req.user);
    if (save) data.chatId = await saveChat(db, req.user.id, 'fitness-advice', data.advice, { context });
    send(res, save ? 201 : 200, `Fitness advice ${save ? 'saved' : 'generated'} successfully`, data);
  });

  assistant.post('/public/fitness-advice', advice());
  assistant.post('/fitness-advice', protect, advice({ save: true }));
  fitness.post('/advice', protect, advice({ save: true, fixed: true }));
  assistant.post('/nutrition-recommendation', protect, asyncHandler(async (req, res) => {
    const data = await recommendNutrition(db, generate, req.user, req.body ?? {});
    send(res, 201, 'Dynamic nutrition recommendation saved successfully', data);
  }));
  assistant.post('/workout-recommendation', protect, asyncHandler(async (req, res) => {
    const { fitnessGoals, fitnessLevel, availableTime, availableEquipment, preferences } = req.body ?? {};
    if (!fitnessGoals || !fitnessLevel || !availableTime) {
      throw new AppError('Please provide required fields: fitnessGoals, fitnessLevel, availableTime', 400);
    }
    const recommendation = {
      type: 'strength', difficulty: fitnessLevel, duration: availableTime,
      exercises: [
        { name: 'Push-ups', sets: 3, reps: 10, rest: 60, category: 'strength', muscleGroups: ['chest', 'triceps', 'shoulders'] },
        { name: 'Squats', sets: 3, reps: 15, rest: 60, category: 'strength', muscleGroups: ['quads', 'glutes', 'hamstrings'] },
        { name: 'Plank', sets: 3, duration: 30, rest: 60, category: 'strength', muscleGroups: ['abs', 'core'] },
      ],
      totalCalories: 150, notes: 'This workout focuses on building strength and endurance.',
    };
    const chatId = await saveChat(db, req.user.id, 'workout-recommendation', recommendation,
      { fitnessGoals, fitnessLevel, availableTime, availableEquipment, preferences });
    send(res, 201, 'Workout recommendation saved successfully', { recommendation, userProfile: profile(req.user), chatId });
  }));

  for (const [type, label] of Object.entries({
    'workout-recommendation': 'Workout recommendations',
    'nutrition-recommendation': 'Nutrition recommendations',
    'fitness-advice': 'Fitness advice',
    'chat-history': 'Chat history',
  })) {
    assistant.get(`/${type}`, protect, asyncHandler(async (req, res) => {
      const chatHistory = type === 'chat-history';
      const { rows } = await db.query(`SELECT ${fields} FROM fitlife.chats WHERE user_id = $1
        ${chatHistory ? 'ORDER BY created_at, id' : 'AND type = $2 ORDER BY created_at DESC, id'}`,
      chatHistory ? [req.user.id] : [req.user.id, type]);
      send(res, 200, `${label} retrieved successfully`, rows);
    }));
  }
  assistant.delete('/chat-history', protect, asyncHandler(async (req, res) => {
    const { rowCount: deletedCount } = await db.query('DELETE FROM fitlife.chats WHERE user_id = $1', [req.user.id]);
    res.json({ success: true, message: 'Chat history deleted successfully', deletedCount });
  }));
  return { assistant, fitness };
}
