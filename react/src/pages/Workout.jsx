import React, { useState } from 'react';
import { FiPlus, FiTrash2 } from 'react-icons/fi';
import JournalLayout from '../components/JournalLayout';
import JournalDialog from '../components/JournalDialog';
import { generateWorkoutPlan, getExerciseRecommendations } from '../utils/geminiApi';
import CustomDropdown from '../components/CustomDropdown';
import ApiService from '../utils/api';


const Workout = () => {
  const [workoutList, setWorkoutList] = useState([
    { id: 1, name: 'Bench Press', sets: 4, reps: 10 },
    { id: 2, name: 'Incline Dumbbell Press', sets: 3, reps: 12 },
    { id: 3, name: 'Tricep Dips', sets: 3, reps: 15 }
  ]);
  const [completedExercisesCount, setCompletedExercisesCount] = useState(0);
  const [totalExercisesCount, setTotalExercisesCount] = useState(workoutList.length);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedMuscleGroup, setSelectedMuscleGroup] = useState('Select Muscle Group');
  const [selectedSubgroup, setSelectedSubgroup] = useState('Select Subgroup');
  const [selectedExercise, setSelectedExercise] = useState('Select Exercise');
  const [modalExercise, setModalExercise] = useState('Select Exercise');
  const [modalSets, setModalSets] = useState('');
  const [modalReps, setModalReps] = useState('');
  // AI Workout Features
  const [showPreferencesModal, setShowPreferencesModal] = useState(false);
  const [aiRecommendations, setAiRecommendations] = useState([]);
  const [isLoadingRecommendations, setIsLoadingRecommendations] = useState(false);
  const [exerciseDetails, setExerciseDetails] = useState(null);
  const [currentVideoUrl, setCurrentVideoUrl] = useState('https://www.youtube.com/embed/vcBig73ojpE');
  const [userPreferences, setUserPreferences] = useState({
    goals: [],
    experience: 'Beginner',
    equipment: [],
    timeAvailable: '30-45 minutes',
    bodyParts: [],
    frequency: '3-4 times per week'
  });

  const [completionNotice, setCompletionNotice] = useState('');

  const subgroupOptions = {
    'Chest': ['Upper Chest', 'Lower Chest', 'Inner Chest', 'Outer Chest'],
    'Back': ['Upper Back', 'Lower Back', 'Lats', 'Traps'],
    'Legs': ['Quads', 'Hamstrings', 'Calves', 'Glutes'],
    'Arms': ['Biceps', 'Triceps', 'Forearms'],
    'Shoulders': ['Front Delts', 'Side Delts', 'Rear Delts'],
    'Core': ['Abs', 'Obliques', 'Lower Abs'],
    'Full Body': ['General']
  };

  const exerciseOptions = {
    'Upper Chest': ['Incline Dumbbell Press', 'Incline Barbell Press', 'Incline Push Ups'],
    'Lower Chest': ['Decline Bench Press', 'Decline Push Ups'],
    'Inner Chest': ['Close-Grip Push Ups', 'Pec Deck'],
    'Outer Chest': ['Wide Grip Bench Press', 'Cable Fly'],
    'Upper Back': ['Face Pull', 'Reverse Fly', 'Seated Row'],
    'Lower Back': ['Back Extension', 'Superman', 'Good Morning'],
    'Lats': ['Lat Pulldown', 'Pull Ups', 'Straight-Arm Pulldown'],
    'Traps': ['Barbell Shrug', 'Dumbbell Shrug', 'Upright Row'],
    'Quads': ['Barbell Squat', 'Leg Press', 'Lunges'],
    'Hamstrings': ['Leg Curl', 'Romanian Deadlift', 'Glute Ham Raise'],
    'Calves': ['Standing Calf Raise', 'Seated Calf Raise', 'Donkey Calf Raise'],
    'Glutes': ['Hip Thrust', 'Glute Bridge', 'Cable Kickback'],
    'Biceps': ['Bicep Curl', 'Hammer Curl', 'Concentration Curl'],
    'Triceps': ['Tricep Dips', 'Tricep Pushdown', 'Overhead Tricep Extension'],
    'Forearms': ['Wrist Curl', 'Reverse Curl', 'Farmer\'s Walk'],
    'Front Delts': ['Front Raise', 'Overhead Press', 'Arnold Press'],
    'Side Delts': ['Lateral Raise', 'Cable Lateral Raise'],
    'Rear Delts': ['Reverse Fly', 'Rear Delt Row', 'Face Pull'],
    'Abs': ['Crunches', 'Plank', 'Leg Raise', 'Bicycle Crunch'],
    'Obliques': ['Side Plank', 'Russian Twist', 'Woodchopper'],
    'Lower Abs': ['Reverse Crunch', 'Hanging Leg Raise', 'Mountain Climbers'],
    'General': ['Burpees', 'Mountain Climbers', 'Jumping Jacks', 'Bear Crawl']
  };

  const [doneFormOpenFor, setDoneFormOpenFor] = useState(null);
  const [doneFormData, setDoneFormData] = useState({ weight: '', satisfied: false });

  const removeExercise = (id) => {
    setWorkoutList(prev => prev.filter(exercise => exercise.id !== id));
    setTotalExercisesCount(prev => Math.max(prev - 1, 0));
  };

  const addExercise = async (e) => {
    e.preventDefault();
    if (modalExercise === 'Select Exercise' || !modalSets || !modalReps) {
      alert('Please fill in all fields');
      return;
    }
    
    try {
      // Create exercise data for database
      const exerciseData = {
        name: modalExercise,
        description: `${modalExercise} exercise with ${modalSets} sets and ${modalReps} reps`,
        category: 'strength',
        muscleGroups: ['full-body'], // Default to full-body, can be enhanced later
        equipment: ['bodyweight'], // Default to bodyweight, can be enhanced later
        difficulty: 'beginner',
        instructions: [
          `Perform ${modalExercise}`,
          `Complete ${modalSets} sets`,
          `Do ${modalReps} repetitions per set`,
          'Focus on proper form and controlled movements'
        ],
        estimatedDuration: 5
      };

      // Save exercise to database
      const response = await ApiService.createExercise(exerciseData);
      
      if (response.success) {
        console.log('✅ Exercise saved to database:', response.data);
        
        // Add to local workout list
        const newExercise = {
          id: Date.now(),
          name: modalExercise,
          sets: parseInt(modalSets),
          reps: parseInt(modalReps),
          exerciseId: response.data._id // Store the database ID
        };
        
        setWorkoutList(prev => [...prev, newExercise]);
        setTotalExercisesCount(prev => prev + 1);
        setModalExercise('Select Exercise');
        setModalSets('');
        setModalReps('');
        setShowAddModal(false);
        
        // Exercise saved successfully (no alert - silent backend operation)
      }
    } catch (error) {
      console.error('❌ Error saving exercise to database:', error);
      
      // Still add to local list even if database save fails (silent operation)
      const newExercise = {
        id: Date.now(),
        name: modalExercise,
        sets: parseInt(modalSets),
        reps: parseInt(modalReps)
      };
      
      setWorkoutList(prev => [...prev, newExercise]);
      setTotalExercisesCount(prev => prev + 1);
      setModalExercise('Select Exercise');
      setModalSets('');
      setModalReps('');
      setShowAddModal(false);
    }
  };

  const toggleDoneForm = (exerciseId) => {
    setDoneFormOpenFor(prev => (prev === exerciseId ? null : exerciseId));
    setDoneFormData({ weight: '', satisfied: false });
  };

  const handleDoneFormChange = (e) => {
    const { name, value, type, checked } = e.target;
    setDoneFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleDoneFormSubmit = (e, exerciseId) => {
    e.preventDefault();
    // Here you can handle the submitted data (e.g., save to backend)
    const exercise = workoutList.find(item => item.id === exerciseId);
    if (!exercise) return;
    setCompletedExercisesCount(count => Math.min(count + 1, totalExercisesCount));
    setCompletionNotice(`Completed ${exercise.name}.`);
    setWorkoutList(prev => prev.filter(exercise => exercise.id !== exerciseId));
    setDoneFormOpenFor(null);
    setDoneFormData({ weight: '', satisfied: false });
  };

  const getCurrentSubgroupOptions = () => {
    return subgroupOptions[selectedMuscleGroup] || [];
  };

  const getCurrentExerciseOptions = () => {
    return exerciseOptions[selectedSubgroup] || [];
  };

  const getAllExercises = () => {
    return Object.values(exerciseOptions).flat();
  };

  const selectAIExercise = (exercise) => {
    setSelectedExercise(exercise.name);
    setCurrentVideoUrl(generateVideoUrl(exercise.name, exercise.videoSearchKeywords));
    setExerciseDetails(exercise); // Set details for AI insights section
  };

  // AI Workout Helper Functions
  const generateVideoUrl = (exerciseName = selectedExercise, keywords) => {
    const normalize = (s = '') => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const includesAll = (hay, needles) => needles.every(n => hay.includes(n));
    const videoMap = {
      // Core/common
      'push ups': 'https://www.youtube.com/embed/IODxDxX7oi4',
      'push ups proper form': 'https://www.youtube.com/embed/IODxDxX7oi4',
      // Chest
      'bench press': 'https://www.youtube.com/embed/rT7DgCr-3pg',
      'incline dumbbell press': 'https://www.youtube.com/embed/8iPEnn-ltC8',
      'incline barbell press': 'https://www.youtube.com/embed/IP4oeKh5j20',
      'incline push ups': 'https://www.youtube.com/embed/cfTFJFwGWU4',
      'decline bench press': 'https://www.youtube.com/embed/LfyQBUKR8SE',
      'decline push ups': 'https://www.youtube.com/embed/SKPab2YC8BE',
      'close grip push ups': 'https://www.youtube.com/embed/cfZmpElGrZw',
      'pec deck': 'https://www.youtube.com/embed/Z57CtFmRMxQ',
      'wide grip bench press': 'https://www.youtube.com/embed/rxD321l2svE',
      'cable fly': 'https://www.youtube.com/embed/QENKPHhQVi4',
      // Back
      'face pull': 'https://www.youtube.com/embed/rep-qVOkqgk',
      'reverse fly': 'https://www.youtube.com/embed/JoCRRZ3zRtI',
      'seated row': 'https://www.youtube.com/embed/xQNrFHEMhI4',
      'back extension': 'https://www.youtube.com/embed/qtdyyRVCZ2E',
      'superman': 'https://www.youtube.com/embed/cc6UVRS7PW4',
      'good morning': 'https://www.youtube.com/embed/YuWLAKuBx6E',
      'lat pulldown': 'https://www.youtube.com/embed/CAwf7n6Luuc',
      'pull ups': 'https://www.youtube.com/embed/eGo4IYlbE5g',
      'straight arm pulldown': 'https://www.youtube.com/embed/kiuVA0gs3EI',
      'barbell shrug': 'https://www.youtube.com/embed/g6qbq4Lf1FI',
      'dumbbell shrug': 'https://www.youtube.com/embed/g6qbq4Lf1FI',
      'upright row': 'https://www.youtube.com/embed/zD_bEhFUHWA',
      // Legs
      'barbell squat': 'https://www.youtube.com/embed/ultWZbUMPL8',
      'leg press': 'https://www.youtube.com/embed/IZxyjW7MPJQ',
      'lunges': 'https://www.youtube.com/embed/QOVaHwm-Q6U',
      'leg curl': 'https://www.youtube.com/embed/1Tq3QdYUuHs',
      'romanian deadlift': 'https://www.youtube.com/embed/jEy_czb3RKA',
      'glute ham raise': 'https://www.youtube.com/embed/tz8HbTRqa0Y',
      'standing calf raise': 'https://www.youtube.com/embed/gwLzBJYoWlI',
      'seated calf raise': 'https://www.youtube.com/embed/JbyjNymZOt0',
      'donkey calf raise': 'https://www.youtube.com/embed/2KEDXrAHzJY',
      'hip thrust': 'https://www.youtube.com/embed/SEdqd1n0cvg',
      'glute bridge': 'https://www.youtube.com/embed/OUgsJ8-Vi0E',
      'cable kickback': 'https://www.youtube.com/embed/umKR5-cQEpc',
      // Arms
      'bicep curl': 'https://www.youtube.com/embed/ykJmrZ5v0Oo',
      'hammer curl': 'https://www.youtube.com/embed/zC3nLlEvin4',
      'concentration curl': 'https://www.youtube.com/embed/ebk4rJ5t5eE',
      'tricep dips': 'https://www.youtube.com/embed/0326dy_-CzM',
      'tricep pushdown': 'https://www.youtube.com/embed/2-LAMcpzODU',
      'overhead tricep extension': 'https://www.youtube.com/embed/YbX7Wd8jQ-Q',
      'wrist curl': 'https://www.youtube.com/embed/0lC1DGhG9zY',
      'reverse curl': 'https://www.youtube.com/embed/nRgxYX2Ve9w',
      "farmer s walk": 'https://www.youtube.com/embed/p3QD2GhCJcw',
      // Shoulders
      'front raise': 'https://www.youtube.com/embed/cxY9s0UBnhE',
      'overhead press': 'https://www.youtube.com/embed/2yjwXTZQDDI',
      'arnold press': 'https://www.youtube.com/embed/6Z15_WdXmVw',
      'lateral raise': 'https://www.youtube.com/embed/3VcKaXpzqRo',
      'cable lateral raise': 'https://www.youtube.com/embed/VgV7dCjxJAc',
      'rear delt row': 'https://www.youtube.com/embed/MiRAi2KOfRQ',
      // Core
      'crunches': 'https://www.youtube.com/embed/Xyd_fa5zoEU',
      'plank': 'https://www.youtube.com/embed/ASdvN_XEl_c',
      'leg raise': 'https://www.youtube.com/embed/JB2oyawG9KI',
      'bicycle crunch': 'https://www.youtube.com/embed/9FGilxCbdz8',
      'side plank': 'https://www.youtube.com/embed/K2VljzCC16g',
      'russian twist': 'https://www.youtube.com/embed/DJQGX2J4IVw',
      'woodchopper': 'https://www.youtube.com/embed/pAplQXk3dkU',
      'reverse crunch': 'https://www.youtube.com/embed/Wp4BlxcFTkE',
      'hanging leg raise': 'https://www.youtube.com/embed/hdng3Nm1x_E',
      'mountain climbers': 'https://www.youtube.com/embed/nmwgirgXLYM',
      // Full Body
      'burpees': 'https://www.youtube.com/embed/auBLPXO8Fww',
      'jumping jacks': 'https://www.youtube.com/embed/dmYwZH_BNd0',
      'bear crawl': 'https://www.youtube.com/embed/wKl4IxVMvQ8'
    };

    const normName = normalize(exerciseName);
    if (videoMap[normName]) return videoMap[normName];

    // Try partial fuzzy match
    const tokens = normName.split(' ').filter(Boolean);
    const entry = Object.entries(videoMap).find(([key]) => includesAll(key, tokens));
    if (entry) return entry[1];

    // Try keywords if provided
    if (keywords) {
      const normKw = normalize(keywords);
      const kwTokens = normKw.split(' ').filter(Boolean);
      const byKw = Object.entries(videoMap).find(([key]) => includesAll(key, kwTokens));
      if (byKw) return byKw[1];
    }

    // Default fallback
    return 'https://www.youtube.com/embed/vcBig73ojpE';
  };

  // Helper to get representative exercise for subgroup or muscle group
  const getRepresentativeExercise = () => {
    if (selectedExercise !== 'Select Exercise') {
      return selectedExercise;
    }
    if (selectedSubgroup !== 'Select Subgroup') {
      const exercises = exerciseOptions[selectedSubgroup];
      if (exercises && exercises.length > 0) {
        return exercises[0];
      }
    }
    if (selectedMuscleGroup !== 'Select Muscle Group') {
      const subgroups = subgroupOptions[selectedMuscleGroup];
      if (subgroups && subgroups.length > 0) {
        const firstSubgroup = subgroups[0];
        const exercises = exerciseOptions[firstSubgroup];
        if (exercises && exercises.length > 0) {
          return exercises[0];
        }
      }
    }
    return null;
  };

  const getAIRecommendations = async () => {
    if (selectedMuscleGroup === 'Select Muscle Group') {
      alert('Please select a muscle group first');
      return;
    }

    setIsLoadingRecommendations(true);
    try {
      const recommendations = await getExerciseRecommendations(
        selectedMuscleGroup.toLowerCase(),
        userPreferences.equipment,
        userPreferences.experience.toLowerCase()
      );
      const list = recommendations.exercises || [];
      setAiRecommendations(list);

      // Show the first AI recommendation as preview with correct video
      if (list.length > 0) {
        const first = list[0];
        setSelectedExercise(first.name);
        setCurrentVideoUrl(generateVideoUrl(first.name, first.videoSearchKeywords));
        setExerciseDetails(first);
      } else {
        // Fallback to representative selection
        const exerciseForVideo = getRepresentativeExercise();
        if (exerciseForVideo) {
          setCurrentVideoUrl(generateVideoUrl(exerciseForVideo));
        }
      }
    } catch (error) {
      console.error('Error getting AI recommendations:', error);
      alert('Failed to get AI recommendations. Please try again.');
    } finally {
      setIsLoadingRecommendations(false);
    }
  };


  const generateWorkoutFromPreferences = async () => {
    setIsLoadingRecommendations(true);
    try {
      const workoutPlan = await generateWorkoutPlan(userPreferences);
      if (workoutPlan.workoutPlan && workoutPlan.workoutPlan.exercises) {
        setAiRecommendations(workoutPlan.workoutPlan.exercises);
        
        // Transform the data to match backend expectations
        const transformedExercises = workoutPlan.workoutPlan.exercises.map(exercise => ({
          name: exercise.name,
          description: exercise.instructions || `${exercise.name} exercise`,
          muscleGroups: exercise.targetMuscles || ['full-body'],
          equipment: ['bodyweight'], // Default equipment
          difficulty: userPreferences.experience || 'intermediate',
          sets: exercise.sets || 3,
          reps: parseInt(exercise.reps) || 10, // Convert string to number
          rest: parseInt(exercise.restTime) || 60, // Convert string to number
          instructions: exercise.instructions ? [exercise.instructions] : [`Perform ${exercise.name}`],
          estimatedDuration: 5, // Default duration
          notes: exercise.tips || ''
        }));
        
        // Update preview/video with the first generated exercise
        const firstGen = workoutPlan.workoutPlan.exercises[0];
        if (firstGen) {
          setSelectedExercise(firstGen.name);
          setCurrentVideoUrl(generateVideoUrl(firstGen.name, firstGen.videoKeywords));
          setExerciseDetails(firstGen);
        }

        // Save AI workout to database
        try {
          const response = await ApiService.generateAIWorkout(userPreferences, { exercises: transformedExercises });
          if (response.success) {
            console.log('✅ AI workout saved to database:', response.data.workout._id);
            console.log(`✅ ${response.data.exercisesCount} exercises saved`);
          }
        } catch (dbError) {
          console.error('❌ Error saving AI workout to database:', dbError);
          // Continue with local state even if database save fails
        }
      }
    } catch (error) {
      console.error('Error generating workout plan:', error);
      alert('Failed to generate workout plan. Please try again.');
    } finally {
      setIsLoadingRecommendations(false);
    }
  };

  const updatePreference = (key, value) => {
    setUserPreferences(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const togglePreferenceArray = (key, value) => {
    setUserPreferences(prev => ({
      ...prev,
      [key]: prev[key].includes(value) 
        ? prev[key].filter(item => item !== value)
        : [...prev[key], value]
    }));
  };

  return (
    <div className="journal-app">
      <JournalLayout title="Today’s workout" description="Build your session, then mark off each exercise as you go."
        sections={[["workout-session", "Session"], ["exercise-library", "Exercise library"], ["workout-videos", "Popular videos"]]}>
          <section id="workout-session" tabIndex={-1} className="journal-panel" aria-labelledby="workout-session-title">
            <div className="journal-section-heading">
              <div>
                <h2 id="workout-session-title">Session log</h2>
                <p className="journal-muted">Start with the example exercises or add your own.</p>
              </div>
              <button type="button" onClick={() => setShowAddModal(true)} className="journal-action">
                <FiPlus aria-hidden="true" /> Add exercise
              </button>
            </div>
            <div className="session-progress">
              <p>{completedExercisesCount} of {totalExercisesCount} exercises completed</p>
              {totalExercisesCount > 0 && <progress aria-label="Session completion" max={totalExercisesCount} value={completedExercisesCount} />}
            </div>
            {workoutList.length === 0 && <p className="journal-empty">No exercises left in this session. Add an exercise to keep going.</p>}
            <p className="journal-notice" role="status">{completionNotice}</p>
            <ul className="workout-ledger">
              {workoutList.map((exercise) => (
                <li key={exercise.id} className="workout-entry">
                  <div className="workout-line">
                    <div className="workout-name">
                      <strong>{exercise.name}</strong>
                      <span>{exercise.sets} sets × {exercise.reps} reps</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => removeExercise(exercise.id)}
                        className="journal-icon"
                        aria-label={`Remove ${exercise.name}`}
                      >
                        <FiTrash2 aria-hidden="true" />
                      </button>
                      <button
                        onClick={() => toggleDoneForm(exercise.id)}
                        className="journal-secondary"
                        aria-label={`Mark ${exercise.name} done`}
                        aria-expanded={doneFormOpenFor === exercise.id}
                      >
                        Done
                      </button>
                    </div>
                  </div>
                  {doneFormOpenFor === exercise.id && (
                    <form 
                      onSubmit={(e) => handleDoneFormSubmit(e, exercise.id)} 
                      className="mt-2 p-4 bg-[var(--journal-panel)] rounded-xl space-y-3"
                    >
                      <div>
                        <label className="block text-sm mb-1" htmlFor={`weight-${exercise.id}`}>Today’s weight lifted</label>
                        <input
                          id={`weight-${exercise.id}`}
                          name="weight"
                          type="number"
                          value={doneFormData.weight}
                          onChange={handleDoneFormChange}
                          className="w-full p-2 rounded bg-[var(--journal-panel)] border border-gray-600 text-white"
                          min="0"
                          step="any"
                          required
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          id={`satisfied-${exercise.id}`}
                          name="satisfied"
                          type="checkbox"
                          checked={doneFormData.satisfied}
                          onChange={handleDoneFormChange}
                          className="w-4 h-4"
                        />
                        <label htmlFor={`satisfied-${exercise.id}`} className="text-sm select-none">Satisfied with progress</label>
                      </div>
                      <button
                        type="submit"
                        className="journal-action"
                      >
                        Log completion
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {/* Video Demonstration Area */}
          <section id="exercise-library" tabIndex={-1} className="journal-panel" aria-labelledby="exercise-library-title">
            <div className="journal-section-heading">
              <h2 id="exercise-library-title">Exercise library</h2>
              <div className="journal-tools">
                <button 
                  onClick={() => setShowPreferencesModal(true)}
                  className="journal-secondary"
                >
                  <i className="mr-1 fas fa-robot"></i> AI Preferences
                </button>
                <button 
                  onClick={getAIRecommendations}
                  disabled={isLoadingRecommendations || selectedMuscleGroup === 'Select Muscle Group'}
                  className="journal-secondary"
                >
                  {isLoadingRecommendations ? (
                    <><i className="mr-1 fas fa-spinner fa-spin"></i> Loading...</>
                  ) : (
                    <><i className="mr-1 fas fa-magic"></i> AI Recommendations</>
                  )}
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-4 mb-4 md:flex-row">
              {/* Muscle Group Dropdown */}
              <div className="w-full md:w-1/3">
                <CustomDropdown
                  label="Muscle Group"
                  options={Object.keys(subgroupOptions)}
                  value={selectedMuscleGroup === 'Select Muscle Group' ? '' : selectedMuscleGroup}
                  onChange={opt => {
                    setSelectedMuscleGroup(opt);
                    setSelectedSubgroup('Select Subgroup');
                    setSelectedExercise('Select Exercise');
                  }}
                  placeholder="Select Muscle Group"
                />
              </div>

              {/* Subgroup Dropdown */}
              <div className="w-full md:w-1/3">
                <CustomDropdown
                  label="Subgroup"
                  options={getCurrentSubgroupOptions()}
                  value={selectedSubgroup === 'Select Subgroup' ? '' : selectedSubgroup}
                  onChange={opt => {
                    setSelectedSubgroup(opt);
                    setSelectedExercise('Select Exercise');
                  }}
                  placeholder="Select Subgroup"
                />
              </div>

              {/* Exercise Dropdown */}
              <div className="w-full md:w-1/3">
                <CustomDropdown
                  label="Exercise"
                  options={getCurrentExerciseOptions()}
                  value={selectedExercise === 'Select Exercise' ? '' : selectedExercise}
                  onChange={opt => {
                    setSelectedExercise(opt);
                    setCurrentVideoUrl(generateVideoUrl(opt));
                    setExerciseDetails(null);
                  }}
                  placeholder="Select Exercise"
                />
              </div>
            </div>
            
            {/* Quick Exercise Access */}
            <div className="workout-quick">
              <p className="text-sm font-semibold mb-3 text-[var(--journal-accent)]">Quick picks</p>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2">
                {[
                  'Push-Ups', 'Bench Press', 'Barbell Squat', 'Pull Ups', 
                  'Plank', 'Bicep Curl', 'Lunges', 'Tricep Dips'
                ].map((exercise) => (
                  <button
                    key={exercise}
                    onClick={() => {
                      setSelectedExercise(exercise);
                      setCurrentVideoUrl(generateVideoUrl(exercise));
                      setExerciseDetails(null);
                    }}
                    className="text-xs p-2 bg-[var(--journal-panel)] hover:bg-[var(--journal-accent)] hover:text-black rounded-lg transition font-medium"
                  >
                    {exercise}
                  </button>
                ))}
                {aiRecommendations.length > 0 && (
                  <>
                    {aiRecommendations.map((exercise, index) => (
                      <button
                        key={`ai-${index}` }
                        onClick={() => selectAIExercise(exercise)}
                        className="text-xs p-2 bg-[var(--journal-panel)] hover:bg-[var(--journal-accent)] hover:text-black rounded-lg transition font-medium"
                      >
                        {exercise.name}
                      </button>
                    ))}
                  </>
                )}
              </div>
            </div>

            <div className="workout-video">
              <iframe loading="lazy" src={currentVideoUrl} title={`${selectedExercise === 'Select Exercise' ? 'Exercise' : selectedExercise} Demo Video`} allowFullScreen />
            </div>

            {/* Exercise Details and Mistakes Section */}
            <div className="mt-6 space-y-4">
              {exerciseDetails && (
                <div className="p-4 rounded-xl bg-[var(--journal-panel)] border-l-4 border-[var(--journal-accent)]">
                  <div className="flex items-center mb-2">
                    <span className="text-2xl mr-2 text-[var(--journal-accent)]">🤖</span>
                    <span className="font-extrabold text-lg text-[var(--journal-accent)] tracking-wide">AI Exercise Insights</span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
                    <div>
                      <p className="font-semibold text-[var(--journal-accent)] mb-1">Difficulty Level:</p>
                      <p className="text-gray-300">{exerciseDetails.difficulty}/5</p>
                    </div>
                    <div>
                      <p className="font-semibold text-[var(--journal-accent)] mb-1">Recommended Sets x Reps:</p>
                      <p className="text-gray-300">{exerciseDetails.setsRepsRecommendation}</p>
                    </div>
                    <div className="md:col-span-2">
                      <p className="font-semibold text-[var(--journal-accent)] mb-1">Primary Muscles:</p>
                      <p className="text-gray-300">{exerciseDetails.primaryMuscles?.join(', ')}</p>
                    </div>
                    <div className="md:col-span-2">
                      <p className="font-semibold text-[var(--journal-accent)] mb-1">Form Instructions:</p>
                      <p className="text-gray-300">{exerciseDetails.instructions}</p>
                    </div>
                  </div>
                </div>
              )}

              <div className="p-4 rounded-xl bg-[var(--journal-panel)] shadow-inner border-l-4 border-[var(--journal-accent)]">
                <div className="flex items-center mb-2">
                  <span className="text-2xl mr-2 text-[var(--journal-accent)]">⚠</span>
                  <span className="font-extrabold text-lg text-[var(--journal-accent)] tracking-wide">Common Mistakes</span>
                </div>
                <ul className="list-disc list-inside space-y-2 text-sm text-[#ffe6b3] font-semibold">
                  {exerciseDetails && exerciseDetails.commonMistakes ? (
                    exerciseDetails.commonMistakes.map((mistake, index) => (
                      <li key={index} className="bg-[#3a2f1a] rounded px-3 py-1">{mistake}</li>
                    ))
                  ) : (
                    <>
                      <li className="bg-[#3a2f1a] rounded px-3 py-1">Using too much weight and sacrificing form</li>
                      <li className="bg-[#3a2f1a] rounded px-3 py-1">Not maintaining a full range of motion</li>
                      <li className="bg-[#3a2f1a] rounded px-3 py-1">Arching the back excessively</li>
                      <li className="bg-[#3a2f1a] rounded px-3 py-1">Improper breathing technique</li>
                    </>
                  )}
                </ul>
              </div>
            </div>
          </section>


          {/* Popular Workout Videos Section */}
          <section id="workout-videos" tabIndex={-1} className="journal-panel" aria-labelledby="workout-videos-title">
            <h2 id="workout-videos-title" className="mb-4">Popular workout videos</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  title: "Perfect Push-Up Form",
                  exercise: "Push-Ups",
                  videoId: "IODxDxX7oi4",
                  duration: "5:30",
                  difficulty: "Beginner",
                  description: "Master the perfect push-up technique"
                },
                {
                  title: "Squat Tutorial",
                  exercise: "Barbell Squat",
                  videoId: "ultWZbUMPL8",
                  duration: "8:45",
                  difficulty: "Intermediate",
                  description: "Complete guide to proper squat form"
                },
                {
                  title: "Deadlift Technique",
                  exercise: "Romanian Deadlift",
                  videoId: "jEy_czb3RKA",
                  duration: "12:20",
                  difficulty: "Advanced",
                  description: "Romanian deadlift for hamstrings"
                },
                {
                  title: "Plank Variations",
                  exercise: "Plank",
                  videoId: "ASdvN_XEl_c",
                  duration: "7:15",
                  difficulty: "Beginner",
                  description: "5 effective plank variations"
                },
                {
                  title: "Bicep Curl Guide",
                  exercise: "Bicep Curl",
                  videoId: "ykJmrZ5v0Oo",
                  duration: "6:30",
                  difficulty: "Beginner",
                  description: "Build bigger biceps with proper form"
                },
                {
                  title: "Pull-Up Progression",
                  exercise: "Pull Ups",
                  videoId: "eGo4IYlbE5g",
                  duration: "10:45",
                  difficulty: "Intermediate",
                  description: "From zero to hero pull-up guide"
                }
              ].map((video, index) => (
                <div 
                  key={index}
                  className="bg-[var(--journal-panel)] rounded-xl overflow-hidden border border-gray-700 hover:border-[var(--journal-accent)] transition cursor-pointer"
                  onClick={() => {
                    setSelectedExercise(video.exercise);
                    setCurrentVideoUrl(`https://www.youtube.com/embed/${video.videoId}`);
                    setExerciseDetails(null);
                  }}
                >
                  <div className="relative">
                    <img 
                      src={`https://img.youtube.com/vi/${video.videoId}/hqdefault.jpg`}
                      alt={video.title}
                      className="w-full h-32 object-cover"
                    />
                    <div className="absolute bottom-2 right-2 bg-black bg-opacity-75 text-white text-xs px-2 py-1 rounded">
                      {video.duration}
                    </div>
                    <div className="absolute top-2 left-2">
                      <span className={`text-xs px-2 py-1 rounded-full font-semibold ${
                        video.difficulty === 'Beginner' ? 'bg-[var(--journal-accent)] text-black' :
                        video.difficulty === 'Intermediate' ? 'bg-[var(--journal-accent)] text-black' :
                        'bg-[#FF6B6B] text-white'
                      }`}>
                        {video.difficulty}
                      </span>
                    </div>
                  </div>
                  <div className="p-3">
                    <h3 className="font-semibold text-white text-sm mb-1">{video.title}</h3>
                    <p className="text-xs text-gray-400 mb-2">{video.description}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[var(--journal-accent)]">{video.exercise}</span>
                      <button className="text-xs bg-[var(--journal-accent)] text-black px-3 py-1 rounded-full font-semibold hover:scale-105 transition">
                        Watch
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
      </JournalLayout>

      {/* AI Preferences Modal */}
      {showPreferencesModal && (
        <JournalDialog title="AI workout preferences" onClose={() => setShowPreferencesModal(false)}>
            <div className="space-y-6">
              {/* Fitness Goals */}
              <div>
                <label className="block mb-2 text-sm font-semibold">Fitness Goals</label>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                  {['Muscle Building', 'Weight Loss', 'Strength', 'Endurance', 'Flexibility', 'General Fitness'].map((goal) => (
                    <button
                      key={goal}
                      onClick={() => togglePreferenceArray('goals', goal)}
                      className={`text-xs p-2 rounded-lg border transition ${
                        userPreferences.goals.includes(goal)
                          ? 'bg-[var(--journal-accent)] text-black border-[var(--journal-accent)]'
                          : 'bg-[var(--journal-panel)] text-gray-300 border-gray-600 hover:border-[var(--journal-accent)]'
                      }`}
                    >
                      {goal}
                    </button>
                  ))}
                </div>
              </div>

              {/* Experience Level */}
              <div>
                <label className="block mb-2 text-sm font-semibold">Experience Level</label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {['Beginner', 'Intermediate', 'Advanced'].map((level) => (
                    <button
                      key={level}
                      onClick={() => updatePreference('experience', level)}
                      className={`text-xs p-2 rounded-lg border transition ${
                        userPreferences.experience === level
                          ? 'bg-[var(--journal-accent)] text-black border-[var(--journal-accent)]'
                          : 'bg-[var(--journal-panel)] text-gray-300 border-gray-600 hover:border-[var(--journal-accent)]'
                      }`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>

              {/* Equipment */}
              <div>
                <label className="block mb-2 text-sm font-semibold">Available Equipment</label>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                  {['Dumbbells', 'Barbell', 'Resistance Bands', 'Pull-up Bar', 'Kettlebells', 'Bodyweight Only'].map((equipment) => (
                    <button
                      key={equipment}
                      onClick={() => togglePreferenceArray('equipment', equipment)}
                      className={`text-xs p-2 rounded-lg border transition ${
                        userPreferences.equipment.includes(equipment)
                          ? 'bg-[var(--journal-accent)] text-black border-[var(--journal-accent)]'
                          : 'bg-[var(--journal-panel)] text-gray-300 border-gray-600 hover:border-[var(--journal-accent)]'
                      }`}
                    >
                      {equipment}
                    </button>
                  ))}
                </div>
              </div>

              {/* Body Parts Focus */}
              <div>
                <label className="block mb-2 text-sm font-semibold">Focus Areas</label>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  {['Chest', 'Back', 'Legs', 'Arms', 'Shoulders', 'Core', 'Full Body', 'Cardio'].map((part) => (
                    <button
                      key={part}
                      onClick={() => togglePreferenceArray('bodyParts', part)}
                      className={`text-xs p-2 rounded-lg border transition ${
                        userPreferences.bodyParts.includes(part)
                          ? 'bg-[var(--journal-accent)] text-black border-[var(--journal-accent)]'
                          : 'bg-[var(--journal-panel)] text-gray-300 border-gray-600 hover:border-[var(--journal-accent)]'
                      }`}
                    >
                      {part}
                    </button>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-center gap-4 mt-8">
                <button 
                  onClick={() => setShowPreferencesModal(false)}
                  className="px-6 py-2 text-white bg-gray-600 rounded-full hover:bg-gray-500"
                >
                  Close
                </button>
                <button 
                  onClick={() => {
                    generateWorkoutFromPreferences();
                    setShowPreferencesModal(false);
                  }}
                  className="px-6 py-2 rounded-full bg-[var(--journal-accent)] text-black font-semibold hover:scale-105 flex items-center"
                >
                  <i className="mr-2 fas fa-magic"></i>
                  Generate AI Workout
                </button>
              </div>
            </div>
        </JournalDialog>
      )}

      {/* Add Exercise Modal */}
      {showAddModal && (
        <JournalDialog title="Add exercise" onClose={() => setShowAddModal(false)}>
            <form onSubmit={addExercise} className="space-y-4">
              <CustomDropdown label="Exercise name" options={getAllExercises()} value={modalExercise === 'Select Exercise' ? '' : modalExercise}
                onChange={setModalExercise} placeholder="Select Exercise" />
              <div>
                <label className="block mb-1 text-sm" htmlFor="exercise-sets">Sets</label>
                <input 
                  type="number" 
                  id="exercise-sets"
                  value={modalSets}
                  onChange={(e) => setModalSets(e.target.value)}
                  className="w-full p-3 rounded-xl border border-gray-600 bg-[var(--journal-panel)] text-white"
                  min="1" 
                  max="20" 
                  placeholder="e.g. 3" 
                  required 
                />
              </div>
              <div>
                <label className="block mb-1 text-sm" htmlFor="exercise-reps">Reps</label>
                <input 
                  type="number" 
                  id="exercise-reps"
                  value={modalReps}
                  onChange={(e) => setModalReps(e.target.value)}
                  className="w-full p-3 rounded-xl border border-gray-600 bg-[var(--journal-panel)] text-white"
                  min="1" 
                  max="50" 
                  placeholder="e.g. 12" 
                  required 
                />
              </div>
              <div className="flex justify-center gap-4 mt-6">
                <button 
                  type="button" 
                  onClick={() => setShowAddModal(false)}
                  className="px-6 py-2 text-white bg-gray-600 rounded-full hover:bg-gray-500"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="px-6 py-2 rounded-full bg-[var(--journal-accent)] text-black font-semibold hover:scale-105"
                >
                  Add to workout
                </button>
              </div>
            </form>
        </JournalDialog>
      )}
    </div>
  );
};

export default Workout;
