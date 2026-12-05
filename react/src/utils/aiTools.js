import ApiService from './api';

async function workoutTool(tool, body) {
  const result = await ApiService.makeRequest(`/api/v1/ai-assistant/public/${tool}`, { method: 'POST', body });
  if (!result.success || !result.data) throw new Error('AI tool unavailable');
  return result.data;
}

export const generateWorkoutPlan = preferences => workoutTool('workout-plan', preferences);
export const getExerciseRecommendations = (muscleGroup, equipment, experience) =>
  workoutTool('exercise-recommendations', { muscleGroup, equipment, experience });

export function getConversationTitle(question) {
  return question.trim().split(/\s+/).slice(0, 5).join(' ').slice(0, 80) || 'Fitness chat';
}

export async function readWorkoutPhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Choose a JPEG, PNG or WebP workout photo up to 5 MB.');
  }
  const imageBase64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const result = await workoutTool('workout-photo', { imageBase64 });
  return [
    `**Exercise:** ${result.exerciseIdentified}`,
    `**Form assessment:** ${result.formAnalysis}`,
    result.targetMuscles?.length && `**Target muscles:** ${result.targetMuscles.join(', ')}`,
    result.overallRating && `**Rating:** ${result.overallRating}`,
    result.improvements?.length && `**Improvement tips:** ${result.improvements.join('; ')}`,
    result.safetyTips?.length && `**Safety reminders:** ${result.safetyTips.join('; ')}`,
  ].filter(Boolean).join('\n');
}
