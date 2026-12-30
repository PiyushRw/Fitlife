import AppError from '../utils/appError.js';

const textFields = [
  'name', 'goal', 'workout', 'workoutType', 'diet', 'dietaryPreferences', 'healthFocus', 'concerns',
  'otherDietaryPreferences', 'otherHealthFocus', 'activityLevel', 'experienceLevel', 'preferredTime',
  'workoutFrequency', 'workoutDuration', 'equipment', 'medicalConditions', 'allergies', 'supplements',
  'sleepGoal', 'stressLevel', 'motivation',
];
const switches = ['notifications', 'socialSharing', 'reminders', 'progressTracking'];
const metrics = ['caloriesBurnt', 'rest', 'heartRate', 'maxBench', 'maxSquat'];
const levels = ['beginner', 'intermediate', 'advanced'];
const goals = ['weight-loss', 'muscle-gain', 'endurance', 'strength', 'flexibility', 'general-fitness'];
const enums = {
  age: ['', 'Under 18', '18–30', '31–45', '46–60', '60+'],
  gender: ['male', 'female', 'other', 'prefer-not-to-say'],
  fitnessLevel: levels,
  mood: ['😄 Happy', '😐 Neutral', '😞 Sad'],
};
const measures = {
  height: { units: ['cm', 'ft'], min: 50, max: 300 },
  weight: { units: ['kg', 'lbs'], min: 20, max: 500 },
};
const defaults = {
  ...Object.fromEntries(textFields.map(key => [key, ''])),
  ...Object.fromEntries(switches.map(key => [key, true])),
  ...Object.fromEntries(metrics.map(key => [key, 0])),
  age: '', gender: 'prefer-not-to-say', height: { unit: 'cm' }, weight: { unit: 'kg' },
  fitnessGoals: [], fitnessLevel: 'beginner', profilePicture: '', preferences: {}, privacySettings: 'public',
  mood: '😄 Happy', fiveKTime: '',
};

export const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
export const cleanText = value => typeof value === 'string' ? value.trim() : '';
const invalid = field => { throw new AppError(`Invalid ${field}`, 400); };
const number = value => Number.isFinite(value) ? value :
  (typeof value === 'string' && value.trim() ? Number(value) : NaN);

export function names(input) {
  const firstName = input.firstName === undefined ? undefined : cleanText(input.firstName);
  const lastName = input.lastName === undefined ? undefined : cleanText(input.lastName);
  if (firstName !== undefined && (!firstName || firstName.length > 50)) invalid('first name');
  if (lastName !== undefined && (typeof input.lastName !== 'string' || lastName.length > 50)) invalid('last name');
  return { firstName, lastName };
}

export function profilePatch(input) {
  const profile = {};
  for (const key of Object.keys(defaults)) {
    const value = input[key];
    if (value === undefined || key === 'preferences') continue;
    if (Object.hasOwn(enums, key)) {
      if (!enums[key].includes(value)) invalid(key);
    } else if (key === 'fitnessGoals') {
      if (!Array.isArray(value) || !value.every(goal => goals.includes(goal))) invalid(key);
    } else if (Object.hasOwn(measures, key)) {
      if (!isObject(value)) invalid(key);
      const { units, min, max } = measures[key];
      const unit = value.unit ?? units[0];
      const reading = number(value.value);
      if (!units.includes(unit) || (value.value != null && !(reading >= min && reading <= max))) invalid(key);
      profile[key] = value.value == null ? { unit } : { unit, value: reading };
      continue;
    } else if (switches.includes(key)) {
      if (typeof value !== 'boolean') invalid(key);
    } else if (metrics.includes(key)) {
      const reading = number(value);
      if (!Number.isFinite(reading)) invalid(key);
      profile[key] = reading;
      continue;
    } else if (typeof value !== 'string') {
      invalid(key);
    }
    profile[key] = value;
  }
  return profile;
}

export function accountView(row) {
  const fields = Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, row.profile[key] ?? value]));
  return {
    ...fields, ...publicView(row), email: row.email, isActive: row.is_active, isAdmin: row.is_admin,
    emailVerified: row.email_verified, lastLogin: row.last_login, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

export function publicView(row) {
  return {
    _id: row.id, id: row.id, firstName: row.first_name, lastName: row.last_name,
    fullName: `${row.first_name} ${row.last_name}`, name: row.profile?.name ?? '',
    profilePicture: row.profile?.profilePicture ?? '',
  };
}

export function preferencesView(user) {
  const keys = [...textFields, ...switches, 'privacySettings', 'age', 'weight', 'height', 'fitnessLevel', 'preferences'];
  return Object.fromEntries(keys.map(key => [key, user[key]]));
}