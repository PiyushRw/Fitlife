import { guideRoute } from '../rag/routes.js';
import { wellbeing } from './wellbeing.js';
import express from 'express';
import asyncHandler from 'express-async-handler';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { database, DatabaseUnavailable } from './database.js';
import { createGoogleHandlers } from '../controllers/googleOAuth.js';
import AppError from '../utils/appError.js';
import { accounts } from './accounts.js';
import { cleanText, isObject, names, preferencesView, profilePatch } from './profile.js';
import { workoutRouter } from './workouts.js';
import { journalRouter } from './journal.js';
import { formCoachRouter } from './form-coach.js';
import { nutritionRouter } from './nutrition.js';
import { assistantRouters } from './assistant.js';
import { testimonialRouter } from './testimonials.js';
import { adminRouter } from './admin.js';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const invalid = message => new AppError(message, 400);
const notFound = () => new AppError('User not found', 404);
const normalizedEmail = value => cleanText(value).toLowerCase();
const bcryptInput = password => typeof password === 'string' && Buffer.byteLength(password) <= 72;
const passwordHash = password => {
  if (!bcryptInput(password) || password.length < 6) throw invalid('Password must be at least 6 characters and at most 72 bytes');
  return bcrypt.hash(password, 12);
};
const matches = (password, hash) => bcryptInput(password) && !!hash && bcrypt.compare(password, hash);
const sendUser = (res, user, message) => {
  if (!user) throw notFound();
  res.json({ success: true, ...(message && { message }), data: { user } });
};

function apiRouter(db, { google, analyzeFood, generateAI, youtube }) {
  const router = express.Router();
  const store = accounts(db);
  const tokenFor = id => jwt.sign({ id }, process.env.JWT_SECRET, {
    algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRE || '7d',
  });
  const authenticatedUser = async req => {
    const token = /^Bearer (\S+)$/i.exec(req.get('Authorization') ?? '')?.[1];
    let id;
    if (token) {
      try { ({ id } = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] })); }
      catch { return null; }
    }
    return typeof id === 'string' && uuid.test(id) ? store.get(id) : null;
  };
  const protect = asyncHandler(async (req, res, next) => {
    req.user = await authenticatedUser(req);
    if (!req.user) throw new AppError('Not authorized to access this route', 401);
    next();
  });
  router.post('/guide',rateLimit({windowMs:60000,limit:30}),asyncHandler(guideRoute(db,authenticatedUser)));
  router.route('/wellbeing').get(protect,asyncHandler(wellbeing(db))).put(protect,asyncHandler(wellbeing(db)));
  const sendSession = (res, status, user, message) => res.status(status).json({
    success: true, message, data: { user, token: tokenFor(user._id) },
  });

  router.post('/auth/register', asyncHandler(async (req, res) => {
    const input = { ...req.body };
    const name = cleanText(input.name);
    if (name && (!input.firstName || !input.lastName)) {
      const [first, ...last] = name.split(/\s+/);
      input.firstName = first;
      input.lastName = last.join(' ');
    }
    if (!input.firstName) throw invalid('First name is required.');
    const { firstName, lastName = '' } = names(input);
    const email = normalizedEmail(input.email);
    if (!emailPattern.test(email)) throw invalid('Please enter a valid email');
    const profile = profilePatch({ fitnessGoals: input.fitnessGoals, fitnessLevel: input.fitnessLevel });
    const hash = await passwordHash(input.password);
    const user = await store.register({ firstName, lastName, email, hash, profile });
    if (!user) throw invalid('User with this email already exists');
    sendSession(res, 201, user, 'User registered successfully');
  }));

  router.post('/auth/login', asyncHandler(async (req, res) => {
    const email = normalizedEmail(req.body?.email);
    const password = req.body?.password;
    if (!email || !password) throw invalid('Please provide email and password');
    const credential = await store.credential(email);
    const user = await matches(password, credential?.password_hash) &&
      await store.recordLogin(credential.id, credential.password_hash);
    if (!user) throw new AppError('Invalid credentials', 401);
    sendSession(res, 200, user, 'Login successful');
  }));

  const { start, callback } = createGoogleHandlers({
    ...google,
    async issueSession(identity) {
      const account = await store.google(identity);
      if (!account) throw new Error('No active Google account');
      return tokenFor(account.id);
    },
  });
  router.get('/auth/google/start', start);
  router.get('/auth/google/callback', asyncHandler(callback));

  router.get('/auth/me', protect, (req, res) => sendUser(res, req.user));
  router.put('/auth/change-password', protect, asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    if (!currentPassword || !newPassword) throw invalid('Please provide current and new password');
    const oldHash = await store.passwordHash(req.user.id);
    if (!await matches(currentPassword, oldHash)) throw new AppError('Current password is incorrect', 401);
    if (!await store.changePassword(req.user.id, oldHash, await passwordHash(newPassword))) {
      throw new AppError('Current password is incorrect', 401);
    }
    res.json({ success: true, message: 'Password changed successfully' });
  }));
  router.post('/auth/logout', protect, (req, res) => res.json({ success: true, message: 'Logged out successfully' }));

  function updateProfile({ message, saveOnboarding = false, mergePreferences = false } = {}) {
    return asyncHandler(async (req, res) => {
      const input = req.body;
      if (!isObject(input)) throw invalid('Please provide a profile object');
      const preferences = saveOnboarding ? input : input.preferences;
      if (preferences !== undefined && !isObject(preferences)) throw invalid('preferences');
      const user = await store.update(req.user.id, { ...names(input), profile: profilePatch(input), preferences, mergePreferences });
      sendUser(res, user, message);
    });
  }
  router.put('/auth/profile', protect, updateProfile({ message: 'Profile updated successfully' }));
  router.put('/users/profile', protect, updateProfile({ mergePreferences: true }));
  router.post('/users/preferences', protect, updateProfile({
    message: 'Preferences saved successfully', saveOnboarding: true, mergePreferences: true,
  }));
  router.get('/users/preferences', protect, (req, res) => {
    res.json({ success: true, data: { preferences: preferencesView(req.user) } });
  });
  router.get('/users/profile/:id', asyncHandler(async (req, res) => {
    if (!uuid.test(req.params.id)) throw notFound();
    const id = req.params.id.toLowerCase();
    const viewer = await authenticatedUser(req);
    sendUser(res, viewer?.id === id ? viewer : await store.getPublic(id));
  }));
  router.get('/users/stats', protect, (req, res) => {
    res.json({ success: true, data: { user: req.user, stats: { totalWorkouts: 0, totalCalories: 0, streakDays: 0 } } });
  });
  router.use('/workouts/journal', journalRouter(db, protect));
  router.use('/workouts/form-coach', formCoachRouter(db, { protect, youtube }));
  router.use('/workouts', workoutRouter(db, { protect, authenticatedUser }));
  router.use('/nutrition', nutritionRouter(db, { protect, authenticatedUser, analyzeFood }));
  const { assistant, fitness } = assistantRouters(db, { protect, generateAI });
  router.use('/ai-assistant', assistant);
  router.use('/fitness-advice', fitness);
  router.use('/testimonials', testimonialRouter(db, protect));
  router.use('/admin', adminRouter(db, protect));
  return router;
}

export function createPostgresApp({ db = database, google, analyzeFood, generateAI, youtube } = {}) {
  const app = express();
  app.use(helmet(), compression());
  const origins = [process.env.FRONTEND_URL, 'http://localhost:5173', 'http://localhost:3000'];
  app.use(cors({ origin: origins.filter(Boolean), credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'] }));
  app.use(['/api/v1/guide','/api/v1/wellbeing'], (req,res,next)=>{
    if (['POST','PUT'].includes(req.method) && !req.is('application/json')) return next(new AppError('JSON required',415));
    next();
  },express.json({limit:'16kb',inflate:false}));
  app.put('/api/v1/workouts/journal', (req, res, next) => {
    if (!req.is('application/json')) return next(new AppError('Workout journals require application/json', 415));
    next();
  }, express.json({ limit: '1mb', inflate: false }));
  app.post('/api/v1/workouts/form-coach/sessions', (req, res, next) => {
    if (!req.is('application/json')) return next(new AppError('Form coach sessions require application/json', 415));
    next();
  }, express.json({ limit: '16kb', inflate: false }));
  app.use(express.json({ limit: '10mb' }), express.urlencoded({ extended: true, limit: '10mb' }));

  app.get('/api/health', (req, res) => res.json({ success: true, status: 'healthy', message: 'FitLife API is running' }));
  app.get('/api/health/db', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const { rows: [row] } = await db.query(`SELECT
        (SELECT count(*) FROM fitlife.schema_migrations WHERE filename = ANY($1::text[])) = cardinality($1::text[])
        AND has_table_privilege('fitlife.users', 'SELECT')
        AND (SELECT bool_and(has_column_privilege('fitlife.users', col, 'INSERT'))
          FROM unnest(ARRAY['first_name','last_name','email','password_hash','profile','google_subject','email_verified']) AS cols(col))
        AND (SELECT bool_and(has_column_privilege('fitlife.users', col, 'UPDATE'))
          FROM unnest(ARRAY['first_name','last_name','password_hash','profile','last_login','updated_at','is_active']) AS cols(col))
        AND has_table_privilege('fitlife.contact_messages', 'SELECT')
        AND has_table_privilege('fitlife.contact_messages', 'INSERT')
        AND (SELECT bool_and(has_table_privilege(table_name, privilege)) FROM (VALUES
          ('fitlife.workouts', 'SELECT'), ('fitlife.workouts', 'INSERT'), ('fitlife.workouts', 'UPDATE'), ('fitlife.workouts', 'DELETE'),
          ('fitlife.workout_exercises', 'SELECT'), ('fitlife.workout_exercises', 'INSERT'), ('fitlife.workout_exercises', 'DELETE'),
          ('fitlife.exercises', 'SELECT'), ('fitlife.exercises', 'INSERT'),
          ('fitlife.nutrition_plans', 'SELECT'), ('fitlife.nutrition_plans', 'INSERT'), ('fitlife.nutrition_plans', 'DELETE'),
          ('fitlife.nutrition_plan_meals', 'SELECT'), ('fitlife.nutrition_plan_meals', 'INSERT'),
          ('fitlife.meals', 'SELECT'), ('fitlife.meals', 'INSERT'), ('fitlife.meal_foods', 'SELECT'), ('fitlife.meal_foods', 'INSERT'),
          ('fitlife.food_items', 'SELECT'), ('fitlife.food_items', 'INSERT'),
          ('fitlife.chats', 'SELECT'), ('fitlife.chats', 'INSERT'), ('fitlife.chats', 'DELETE'),
          ('fitlife.testimonials', 'SELECT'), ('fitlife.testimonials', 'INSERT'), ('fitlife.testimonials', 'UPDATE'), ('fitlife.testimonials', 'DELETE'),
          ('fitlife.daily_intakes', 'SELECT'), ('fitlife.daily_intakes', 'INSERT'), ('fitlife.daily_intakes', 'UPDATE'),
          ('fitlife.admin_audit', 'SELECT'), ('fitlife.admin_audit', 'INSERT'),
          ('fitlife.wellbeing_days', 'SELECT'),
          ('fitlife.wellbeing_days', 'INSERT'),
          ('fitlife.wellbeing_days', 'UPDATE'),
          ('fitlife.wellbeing_profiles', 'SELECT'),
          ('fitlife.wellbeing_profiles', 'INSERT'),
          ('fitlife.wellbeing_profiles', 'UPDATE'),
          ('fitlife.workout_journals', 'SELECT'), ('fitlife.workout_journals', 'INSERT'), ('fitlife.workout_journals', 'UPDATE'),
          ('fitlife.form_coach_sessions', 'SELECT'), ('fitlife.form_coach_sessions', 'INSERT')) AS grants(table_name, privilege)) AS ready`,
      [['202612060001_fitlife.sql', '202612060002_testimonial_moderation.sql', '202612060003_admin_audit.sql', '202612060004_form_coach.sql', '202612170001_workout_journals.sql','202612180001_wellbeing.sql']]);
      if (row.ready) return res.json({ success: true, database: 'postgresql', status: 'ready' });
    } catch { /* Connection and schema details stay server-side. */ }
    res.status(503).json({ success: false, database: 'postgresql', status: 'unavailable' });
  });

  app.use('/api/v1', rateLimit({
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    limit: Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
    standardHeaders: true, legacyHeaders: false,
    message: { success: false, error: 'Too many requests from this IP, please try again later.' },
  }));
  app.use('/api/v1', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, apiRouter(db, { google, analyzeFood, generateAI, youtube }));

  app.post('/api/v1/contact', asyncHandler(async (req, res) => {
    const [name, email, subject, message] = ['name', 'email', 'subject', 'message'].map(key => cleanText(req.body?.[key]));
    if (!name || !email || !subject || !message) throw invalid('Please provide all required fields: name, email, subject, message');
    const { rows: [contact] } = await db.query(`INSERT INTO fitlife.contact_messages (name, email, subject, message)
      VALUES ($1, $2, $3, $4) RETURNING id AS "_id", name, email, subject, message, created_at AS "createdAt"`,
    [name, email.toLowerCase(), subject, message]);
    res.status(201).json({ success: true, message: 'Contact message saved successfully', data: contact });
  }));
  app.use((req, res) => res.status(404).json({ success: false, error: 'Not Found' }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof DatabaseUnavailable) return res.status(503).json({ success: false, error: error.message });
    if (error instanceof AppError) return res.status(error.statusCode).json({ success: false, error: error.message });
    if (error.status === 400 || error.status === 413 || error.status === 415) {
      return res.status(error.status).json({ success: false, error: 'Invalid request body' });
    }
    res.status(500).json({ success: false, error: 'Internal Server Error' });
  });
  return app;
}