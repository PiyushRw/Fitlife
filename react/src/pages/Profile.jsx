import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import FitLifeLogo from '../components/FitLifeLogo';
import Sidebar from '../components/Sidebar';
import CustomDropdown from '../components/CustomDropdown';
import Spinner from '../components/Spinner';
import { useAuth } from '../contexts/AuthContext';
import { getAvatarInitials } from '../utils/avatarUtils';
import ApiService from '../utils/api';

const Profile = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentDate, setCurrentDate] = useState(new Date());
  const navigate = useNavigate();

  useEffect(() => {
    const fetchUserData = async () => {
      setLoading(true);
      setError(null);
      try {
        const token = localStorage.getItem('fitlife_token');
        if (!token) {
          navigate('/login');
          return;
        }
        
        try {
          const userData = await ApiService.getProfile();
          if (userData) {
            setProfileData(userData);
          } else {
            throw new Error('Invalid user data received');
          }
        } catch (err) {
          console.error('Profile fetch error:', err);
          setError(err.message);
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchUserData();
  }, [navigate]);

  // Update current date every second for real-time display
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentDate(new Date());
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const [isEditing, setIsEditing] = useState(false);
  const [editableProfileData, setEditableProfileData] = useState(profileData);
  const [showEditModal, setShowEditModal] = useState(false);

  useEffect(() => {
    setEditableProfileData(profileData);
  }, [profileData]);

  const [mood] = useState('happy');
  const [workoutStreak] = useState(7);
  const [healthScore] = useState(78);

  const updateMoodInsight = () => {
    const moodInsights = {
      happy: 'Motivated! Your mood boosts your workout performance.',
      neutral: 'Stable mood. Focus on consistency in your routine.',
      sad: 'Take it easy today. Consider light exercise or rest.'
    };
    return moodInsights[mood];
  };

  // Remove the unused updateHealthScore function

  const updateMoodCorrelation = () => {
    const correlations = {
      happy: 'High mood = +10% steps, +8% calories, +5% sleep',
      neutral: 'Stable mood = +5% steps, +3% calories, +2% sleep',
      sad: 'Low mood = -5% steps, -3% calories, -2% sleep'
    };
    return correlations[mood];
  };

  const setDietGoal = (goal) => {
    console.log('Diet goal set to:', goal);
  };

  // Format current date for display (without time)
  const formatCurrentDate = () => {
    const options = { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric'
    };
    return currentDate.toLocaleDateString('en-US', options);
  };

  // Generate personalized welcome message based on user data
  const generatePersonalizedMessage = () => {
    if (!profileData) return "Welcome! Today is " + formatCurrentDate() + ". Keep pushing towards your fitness goals!";
    
    const messages = [];
    
    // Base message with date
    messages.push(`Today is ${formatCurrentDate()}.`);
    
    // Goal-based message
    if (profileData.goal) {
      const goalMessages = {
        'Lose weight': 'Focus on your weight loss journey',
        'Gain muscle': 'Keep building those muscles',
        'Improve flexibility': 'Stay flexible and mobile',
        'Stay active': 'Maintain your active lifestyle',
        'Build strength': 'Keep getting stronger',
        'Improve endurance': 'Build your endurance',
        'Maintain fitness': 'Keep up your fitness routine',
        'Rehabilitation': 'Stay consistent with your recovery'
      };
      messages.push(goalMessages[profileData.goal] || 'Keep pushing towards your goals');
    }
    
    // Activity level based message
    if (profileData.activityLevel) {
      const activityMessages = {
        'Sedentary': 'Time to get moving!',
        'Lightly active': 'Great start with light activity',
        'Moderately active': 'You\'re doing great with moderate activity',
        'Very active': 'Impressive activity level!',
        'Extremely active': 'You\'re a fitness machine!'
      };
      messages.push(activityMessages[profileData.activityLevel]);
    }
    
    // Performance-based motivation
    if (profileData.caloriesBurnt && profileData.caloriesBurnt > 0) {
      messages.push(`You've burned ${profileData.caloriesBurnt} calories so far.`);
    }
    
    if (profileData.maxBench && profileData.maxBench > 0) {
      messages.push(`Your bench press max is ${profileData.maxBench} lbs.`);
    }
    
    if (profileData.maxSquat && profileData.maxSquat > 0) {
      messages.push(`Your squat max is ${profileData.maxSquat} lbs.`);
    }
    
    // Rest and recovery reminder
    if (profileData.rest && profileData.rest < 7) {
      messages.push('Remember to get enough rest for recovery.');
    }
    
    // Heart rate monitoring
    if (profileData.heartRate && profileData.heartRate > 0) {
      messages.push(`Your heart rate is ${profileData.heartRate} bpm.`);
    }
    
    // Final motivation
    messages.push('Keep pushing!');
    
    return messages.join(' ');
  };

  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const [assigned, setAssigned] = useState({
    Mon: ['Chest'],
    Tue: ['Back'],
    Wed: ['Legs'],
    Thu: ['Arms'],
    Fri: ['Shoulders'],
    Sat: ['Core'],
    Sun: ['Cardio'],
  });
  const [draggedPart, setDraggedPart] = useState(null);

  if (loading) {
    return (
      <div className="bg-[var(--journal-bg)] min-h-screen flex items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-[var(--journal-bg)] min-h-screen flex items-center justify-center">
        <div className="text-red-500 p-4 bg-[var(--journal-panel)] rounded-xl">Error: {error}</div>
      </div>
    );
  }

  if (!profileData) {
    return (
      <div className="bg-[var(--journal-bg)] min-h-screen flex items-center justify-center">
        <div className="text-white p-4 bg-[var(--journal-panel)] rounded-xl">No profile data available.</div>
      </div>
    );
  }

  return (
    <div className="journal-wrap journal-workspace journal-app">
        {/* Sidebar - Full width on mobile, fixed width on desktop */}
          <Sidebar 
            profilePhoto={user?.profilePicture || profileData?.photo || undefined} 
            userName={user?.name || user?.fullName || user?.firstName || profileData?.name || profileData?.fullName || profileData?.firstName || "User"} 
          />

        {/* Main Dashboard */}
        <main className="journal-main min-w-0 space-y-4">
          <header className="journal-page-title"><h1>Schedule</h1><p>Review your week and saved training plans.</p></header>

          {/* Welcome */}
          <section className="journal-panel pr-16 relative">
            {/* Edit icon in top right */}
            {!isEditing && (
              <button
                className="journal-icon absolute top-3 right-3"
                onClick={() => setShowEditModal(true)}
                title="Edit Profile"
              >
                <i className="fas fa-edit"></i>
              </button>
            )}
            <div className="flex items-center space-x-4">
              <Link to="/preference" title="Change Photo" className="block">
                <div className="bg-[var(--journal-raised)] text-white rounded-full w-12 h-12 flex items-center justify-center font-bold text-lg shadow-lg cursor-pointer hover:opacity-80 transition-opacity">
                  {getAvatarInitials(profileData.fullName || profileData.firstName || 'U')}
                </div>
              </Link>
              <div className="text-sm">
                <p className="font-bold">Welcome, {profileData.fullName || profileData.firstName}!</p>
                <p className="text-xs">{generatePersonalizedMessage()}</p>
              </div>
            </div>
          </section>

          {/* Profile Edit Modal */}
          {showEditModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-60 backdrop-blur-sm">
              <div className="relative w-full max-w-md mx-auto bg-[var(--journal-bg)] text-white rounded-2xl shadow-2xl p-4 md:p-6 border border-[var(--journal-line)] max-h-[80vh] overflow-y-auto">
                <button
                  onClick={() => { setShowEditModal(false); setIsEditing(false); setEditableProfileData(profileData); }}
                  className="absolute top-4 right-4 text-[var(--journal-muted)] hover:text-[var(--journal-accent)] text-2xl font-bold focus:outline-none"
                  title="Close"
                >
                  ×
                </button>
                <h2 className="mb-8 text-3xl font-bold text-center">
                  Edit Profile
                </h2>
                <div className="space-y-3">
                  <CustomDropdown
                    label="Goal"
                    options={["Lose weight", "Gain muscle", "Improve flexibility", "Stay active", "Build strength", "Improve endurance", "Maintain fitness", "Rehabilitation"]}
                    value={editableProfileData.goal}
                    onChange={opt => setEditableProfileData({...editableProfileData, goal: opt})}
                    placeholder="Select goal"
                  />
                  <CustomDropdown
                    label="Activity Level"
                    options={["Sedentary", "Lightly active", "Moderately active", "Very active", "Extremely active"]}
                    value={editableProfileData.activityLevel}
                    onChange={opt => setEditableProfileData({...editableProfileData, activityLevel: opt})}
                    placeholder="Select activity level"
                  />
                  <div>
                    <label className="block text-xs font-semibold mb-1">Rest (hrs)</label>
                    <input
                      type="number"
                      value={editableProfileData.rest}
                      onChange={(e) => setEditableProfileData({...editableProfileData, rest: parseInt(e.target.value) || 0})}
                      className="w-full rounded px-2 py-1 bg-[var(--journal-bg)] text-white border border-[var(--journal-line)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Heart Rate (bpm)</label>
                    <input
                      type="number"
                      value={editableProfileData.heartRate}
                      onChange={(e) => setEditableProfileData({...editableProfileData, heartRate: parseInt(e.target.value) || 0})}
                      className="w-full rounded px-2 py-1 bg-[var(--journal-bg)] text-white border border-[var(--journal-line)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Calories Burnt (kcal)</label>
                    <input
                      type="number"
                      value={editableProfileData.caloriesBurnt}
                      onChange={(e) => setEditableProfileData({...editableProfileData, caloriesBurnt: parseInt(e.target.value) || 0})}
                      className="w-full rounded px-2 py-1 bg-[var(--journal-bg)] text-white border border-[var(--journal-line)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Max Bench Press (lbs)</label>
                    <input
                      type="number"
                      value={editableProfileData.maxBench}
                      onChange={(e) => setEditableProfileData({...editableProfileData, maxBench: parseInt(e.target.value) || 0})}
                      className="w-full rounded px-2 py-1 bg-[var(--journal-bg)] text-white border border-[var(--journal-line)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Max Squat (lbs)</label>
                    <input
                      type="number"
                      value={editableProfileData.maxSquat}
                      onChange={(e) => setEditableProfileData({...editableProfileData, maxSquat: parseInt(e.target.value) || 0})}
                      className="w-full rounded px-2 py-1 bg-[var(--journal-bg)] text-white border border-[var(--journal-line)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">5K Time (hh:mm)</label>
                    <input
                      type="text"
                      value={editableProfileData.fiveKTime}
                      onChange={(e) => setEditableProfileData({...editableProfileData, fiveKTime: e.target.value})}
                      className="w-full rounded px-2 py-1 bg-[var(--journal-bg)] text-white border border-[var(--journal-line)]"
                      placeholder="e.g. 22:30"
                    />
                  </div>
                  <CustomDropdown
                    label="Mood"
                    options={["😄 Happy", "😐 Neutral", "😞 Sad"]}
                    value={editableProfileData.mood}
                    onChange={opt => setEditableProfileData({...editableProfileData, mood: opt})}
                    placeholder="Select mood"
                  />
                  <div className="flex space-x-2 mt-3">
                    <button
                      className="bg-[var(--journal-accent)] text-black px-4 py-2 rounded font-semibold hover:bg-[#24a0d4] transition"
                      onClick={async () => {
                        try {
                          const token = localStorage.getItem('fitlife_token');
                          if (!token) {
                            alert('You must be logged in to update profile.');
                            return;
                          }
                          const response = await fetch('/api/v1/users/profile', {
                            method: 'PUT',
                            headers: {
                              'Content-Type': 'application/json',
                              'Authorization': `Bearer ${token}`
                            },
                            body: JSON.stringify(editableProfileData)
                          });
                          if (!response.ok) {
                            const errorData = await response.json();
                            throw new Error(errorData.error || 'Failed to update profile');
                          }
                          const data = await response.json();
                          if (data && data.success && data.data && data.data.user) {
                            setProfileData(data.data.user);
                            setShowEditModal(false);
                            setIsEditing(false);
                          } else {
                            throw new Error('Invalid response from server');
                          }
                        } catch (error) {
                          alert('Error updating profile: ' + error.message);
                        }
                      }}
                    >
                      Save
                    </button>
                    <button
                      className="bg-gray-600 text-white px-4 py-2 rounded font-semibold hover:bg-gray-700 transition"
                      onClick={() => { setEditableProfileData(profileData); setShowEditModal(false); setIsEditing(false); }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Stats */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Workout Streak / Consistency Tracker */}
            <div className="bg-[var(--journal-bg)] rounded-xl p-4 text-center">
              <div className="bg-[var(--journal-accent)] text-black rounded-full w-8 h-8 flex items-center justify-center mx-auto">
                <i className="fas fa-bolt"></i>
              </div>
              <p className="text-sm">Workout Streak</p>
              <p className="text-lg font-bold"><span id="workoutStreakValue">{workoutStreak}</span> days</p>
              <p className="text-xs text-[var(--journal-accent)] mt-1" id="consistencyText">🔥 Consistent! Keep your streak alive.</p>
            </div>
            <div className="bg-[var(--journal-bg)] rounded-xl p-4 text-center">
              <div className="bg-[var(--journal-accent)] text-black rounded-full w-8 h-8 flex items-center justify-center mx-auto">
                {mood === 'happy' ? '😄' : mood === 'neutral' ? '😐' : '😞'}
              </div>
              <p className="text-sm">Mood</p>
              <p id="moodInsight" className="text-xs mt-1 text-[var(--journal-accent)]">{updateMoodInsight()}</p>
            </div>
            <div className="bg-[var(--journal-bg)] rounded-xl p-4 text-center">
              <div className="bg-[var(--journal-accent)] text-black rounded-full w-8 h-8 flex items-center justify-center mx-auto">
                <i className="fas fa-fire"></i>
              </div>
              <p className="text-sm">Calories Burnt</p>
              <p className="text-lg font-bold">{profileData.caloriesBurnt} kcal</p>
            </div>
          </section>

          {/* AI Health Score Widget */}
          <section className="flex flex-col md:flex-row gap-4">
            <div className="bg-[var(--journal-bg)] rounded-xl p-4 flex-1 flex items-center space-x-4">
              <div id="healthScoreCircle" className="w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold text-white bg-green-500 transition-colors">
                <span id="healthScoreValue">{healthScore}</span><span className="text-base font-normal">/100</span>
              </div>
              <div>
                <p className="font-semibold text-sm">AI Health Score</p>
                <p className="text-xs text-[var(--journal-muted)]">Composite: sleep, water, mood, <span className="font-semibold">workout streak</span></p>
                <p className="text-xs" id="healthScoreStatus">Great! Keep it up.</p>
              </div>
            </div>
            {/* Mood vs Performance Correlation Widget */}
            <div className="bg-[var(--journal-bg)] rounded-xl p-4 flex-1">
              <p className="font-semibold text-sm mb-2">Mood vs Performance</p>
              <div className="flex items-center space-x-2 text-xs">
                <span>Mood:</span>
                <span id="moodCorrelationEmoji" className="text-lg">
                  {mood === 'happy' ? '😄' : mood === 'neutral' ? '😐' : '😞'}
                </span>
                <span id="moodCorrelationText" className="ml-2">{updateMoodCorrelation()}</span>
              </div>
            </div>
          </section>

          {/* Goals and Recovery */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-[var(--journal-bg)] p-4 rounded-xl col-span-2 relative">
              <div className="flex items-center justify-between mb-2">
                <p className="font-semibold text-sm">Diet Goals</p>
                <div className="flex items-center space-x-2">
                  <button className="bg-[var(--journal-accent)] text-black px-2 py-1 rounded text-xs font-semibold" onClick={() => setDietGoal('loss')}>Weight Loss</button>
                  <button className="bg-[var(--journal-accent)] text-black px-2 py-1 rounded text-xs font-semibold" onClick={() => setDietGoal('gain')}>Muscle Gain</button>
                </div>
              </div>
              <div className="flex space-x-2 overflow-x-auto scrollbar-thin">
                <span className="w-8 h-8 bg-[var(--journal-accent)] text-black rounded-full flex items-center justify-center text-xs">1500</span>
                <span className="w-8 h-8 bg-[var(--journal-accent)] text-black rounded-full flex items-center justify-center text-xs">1800</span>
                <span className="w-8 h-8 bg-[var(--journal-accent)] text-black rounded-full flex items-center justify-center text-xs">2000</span>
                <span className="w-8 h-8 bg-[var(--journal-accent)] text-black rounded-full flex items-center justify-center text-xs">2200</span>
                <span className="w-8 h-8 bg-[var(--journal-accent)] text-black rounded-full flex items-center justify-center text-xs">2500</span>
              </div>
              <div className="mt-2 text-xs text-[var(--journal-accent)]">
                <i className="fas fa-robot"></i> Suggested: <span id="aiSuggestion">1800</span> based on your last week's burn
              </div>
            </div>

          {/* Recovery Status / Muscle Recovery */}
          <div className="bg-[var(--journal-bg)] p-4 rounded-xl space-y-3">
            <div className="flex items-center mb-1">
              <p className="font-semibold text-sm mr-2">Recovery Status</p>
              <span className="ml-1 text-xs text-[var(--journal-muted)] cursor-pointer" title="Good recovery = better muscle growth and performance">
                <i className="fas fa-info-circle"></i>
              </span>
            </div>
            <div className="flex items-center space-x-3">
              <div className="bg-[var(--journal-accent)] w-8 h-8 rounded-full text-black flex items-center justify-center">
                <i className="fas fa-bed text-xs"></i>
              </div>
              <div>
                <p className="text-xs">Rest</p>
                <p className="text-sm font-bold" id="restScore">{profileData.rest} hrs <span className="text-[10px] text-[var(--journal-muted)]">(Goal: 7+ hrs)</span></p>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <div className="bg-[var(--journal-accent)] w-8 h-8 rounded-full text-black flex items-center justify-center">
                <i className="fas fa-drumstick-bite text-xs"></i>
              </div>
              <div>
                <p className="text-xs">Protein Intake</p>
                <p className="text-sm font-bold" id="proteinScore">120g <span className="text-[10px] text-[var(--journal-muted)]">(Goal: 100g+)</span></p>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <div className="bg-[var(--journal-accent)] w-8 h-8 rounded-full text-black flex items-center justify-center">
                <i className="fas fa-heartbeat text-xs"></i>
              </div>
              <div>
                <p className="text-xs">Heart Rate</p>
                <p className="text-sm font-bold" id="heartRateScore">{profileData.heartRate} bpm <span className="text-[10px] text-[var(--journal-muted)]">(Resting)</span></p>
              </div>
            </div>
          </div>
          </section>

          {/* Tab Navigation */}
          <div className="grid grid-cols-3 gap-1 bg-[var(--journal-bg)] rounded-xl p-1" role="group" aria-label="Schedule views">
            <button
              onClick={() => setActiveTab('overview')}
              aria-pressed={activeTab === 'overview'}
              className={`min-w-0 min-h-11 px-1 py-2 text-sm rounded-lg font-medium ${
                activeTab === 'overview' ? 'bg-[var(--journal-accent)] text-black' : 'text-[var(--journal-muted)] hover:text-white'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('stats')}
              aria-pressed={activeTab === 'stats'}
              className={`min-w-0 min-h-11 px-1 py-2 text-sm rounded-lg font-medium ${
                activeTab === 'stats' ? 'bg-[var(--journal-accent)] text-black' : 'text-[var(--journal-muted)] hover:text-white'
              }`}
            >
              Stats
            </button>
            <button
              onClick={() => setActiveTab('workout')}
              aria-pressed={activeTab === 'workout'}
              className={`min-w-0 min-h-11 px-1 py-2 text-sm rounded-lg font-medium ${
                activeTab === 'workout' ? 'bg-[var(--journal-accent)] text-black' : 'text-[var(--journal-muted)] hover:text-white'
              }`}
            >
              Weekly Workout Plan
            </button>
          </div>

          {/* Tab Content */}
          {activeTab === 'overview' && (
            <div className="grid md:grid-cols-2 gap-8">
              {/* Progress Overview */}
              <div className="bg-[var(--journal-bg)] rounded-2xl p-6">
                <h3 className="text-xl font-bold text-white mb-4">Progress Overview</h3>
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--journal-muted)]">Current Streak</span>
                    <span className="text-[var(--journal-accent)] font-bold">{workoutStreak} days</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--journal-muted)]">Total Workouts</span>
                    <span className="text-[var(--journal-accent)] font-bold">24</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--journal-muted)]">Calories Burned</span>
                    <span className="text-[var(--journal-accent)] font-bold">12,450</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--journal-muted)]">Consistency</span>
                    <span className="text-[var(--journal-accent)] font-bold">85%</span>
                  </div>
                </div>
              </div>

              {/* Recent Activity */}
              <div className="bg-[var(--journal-bg)] rounded-2xl p-6">
                <h3 className="text-xl font-bold text-white mb-4">Recent Activity</h3>
                <div className="space-y-3">
                  <div className="flex items-center space-x-3">
                    <div className="w-3 h-3 bg-[var(--journal-accent)] rounded-full"></div>
                    <span className="text-[var(--journal-muted)]">Completed Upper Body Workout</span>
                    <span className="text-[var(--journal-muted)] text-sm ml-auto">2 hours ago</span>
                  </div>
                  <div className="flex items-center space-x-3">
                    <div className="w-3 h-3 bg-[var(--journal-accent)] rounded-full"></div>
                    <span className="text-[var(--journal-muted)]">Logged 2,100 calories</span>
                    <span className="text-[var(--journal-muted)] text-sm ml-auto">1 day ago</span>
                  </div>
                  <div className="flex items-center space-x-3">
                    <div className="w-3 h-3 bg-[var(--journal-accent)] rounded-full"></div>
                    <span className="text-[var(--journal-muted)]">Completed Cardio Session</span>
                    <span className="text-[var(--journal-muted)] text-sm ml-auto">2 days ago</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'stats' && (
            <ErrorBoundary>
              <StatsTabContent profileData={profileData} />
            </ErrorBoundary>
          )}

          {activeTab === 'workout' && (
            <div className="grid md:grid-cols-3 gap-6">
              <div className="bg-[var(--journal-bg)] rounded-2xl p-6">
                <h3 className="text-lg font-bold text-white mb-4">Weekly Workout Plan</h3>
                <div className="space-y-3">
                  {weekDays.map(day => (
                    <div key={day} className="flex justify-between items-center">
                      <span className="text-[var(--journal-muted)]">{day}</span>
                      <div
                        className="flex-1 flex gap-1 justify-end min-h-[28px]"
                        onDrop={e => {
                          e.preventDefault();
                          if (
                            draggedPart &&
                            (!assigned[day].includes(draggedPart)) &&
                            assigned[day].length < 3
                          ) {
                            // Remove draggedPart from its previous day
                            const prevDay = weekDays.find(d => assigned[d].includes(draggedPart));
                            setAssigned(prev => ({
                              ...prev,
                              [prevDay]: prev[prevDay].filter(p => p !== draggedPart),
                              [day]: [...prev[day], draggedPart],
                            }));
                          }
                          setDraggedPart(null);
                        }}
                        onDragOver={e => {
                          if (assigned[day].length < 3) e.preventDefault();
                        }}
                      >
                        {assigned[day].map(part => (
                          <div
                            key={part}
                            draggable
                            onDragStart={() => setDraggedPart(part)}
                            className="px-2 py-1 rounded bg-gray-700/50 border border-gray-500 text-[var(--journal-muted)] text-xs font-semibold cursor-grab select-none transition hover:bg-gray-600/50"
                            style={{ minWidth: 48, textAlign: 'center', backdropFilter: 'blur(2px)' }}
                          >
                            {part}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-[var(--journal-muted)] mt-2 text-center">Drag a tag to another day to move it (max 3 per day).</p>
              </div>

              <div className="bg-[var(--journal-bg)] rounded-2xl p-6">
                <h3 className="text-lg font-bold text-white mb-4">🏆 Hidden Achievements</h3>
                <div className="space-y-3 max-h-64 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-600 scrollbar-track-gray-800">
                  <div className="bg-[var(--journal-raised)] p-3 rounded-lg">
                    <div className="flex items-center space-x-2">
                      <div className="bg-white/20 rounded-full p-2">
                        <i className="fas fa-fire text-white text-sm"></i>
                      </div>
                      <div>
                        <p className="text-white font-semibold text-sm">7-Day Streak</p>
                        <p className="text-white/80 text-xs">Unlocked 2 days ago</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="bg-[var(--journal-raised)] p-3 rounded-lg">
                    <div className="flex items-center space-x-2">
                      <div className="bg-white/20 rounded-full p-2">
                        <i className="fas fa-dumbbell text-white text-sm"></i>
                      </div>
                      <div>
                        <p className="text-white font-semibold text-sm">First 100kg Bench</p>
                        <p className="text-white/80 text-xs">Unlocked 1 week ago</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="bg-[var(--journal-raised)] p-3 rounded-lg">
                    <div className="flex items-center space-x-2">
                      <div className="bg-white/20 rounded-full p-2">
                        <i className="fas fa-running text-white text-sm"></i>
                      </div>
                      <div>
                        <p className="text-white font-semibold text-sm">5K Under 25min</p>
                        <p className="text-white/80 text-xs">Unlocked 3 days ago</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="bg-[var(--journal-raised)] p-3 rounded-lg opacity-60">
                    <div className="flex items-center space-x-2">
                      <div className="bg-white/20 rounded-full p-2">
                        <i className="fas fa-trophy text-white text-sm"></i>
                      </div>
                      <div>
                        <p className="text-white font-semibold text-sm">30-Day Challenge</p>
                        <p className="text-white/80 text-xs">15/30 days completed</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[var(--journal-raised)] p-3 rounded-lg">
                    <div className="flex items-center space-x-2">
                      <div className="bg-white/20 rounded-full p-2">
                        <i className="fas fa-medal text-white text-sm"></i>
                      </div>
                      <div>
                        <p className="text-white font-semibold text-sm">Perfect Form Master</p>
                        <p className="text-white/80 text-xs">Unlocked 5 days ago</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[var(--journal-raised)] p-3 rounded-lg">
                    <div className="flex items-center space-x-2">
                      <div className="bg-white/20 rounded-full p-2">
                        <i className="fas fa-clock text-white text-sm"></i>
                      </div>
                      <div>
                        <p className="text-white font-semibold text-sm">Early Bird</p>
                        <p className="text-white/80 text-xs">Unlocked 1 week ago</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[var(--journal-raised)] p-3 rounded-lg">
                    <div className="flex items-center space-x-2">
                      <div className="bg-white/20 rounded-full p-2">
                        <i className="fas fa-heartbeat text-white text-sm"></i>
                      </div>
                      <div>
                        <p className="text-white font-semibold text-sm">Cardio King</p>
                        <p className="text-white/80 text-xs">Unlocked 2 weeks ago</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[var(--journal-raised)] p-3 rounded-lg">
                    <div className="flex items-center space-x-2">
                      <div className="bg-white/20 rounded-full p-2">
                        <i className="fas fa-leaf text-white text-sm"></i>
                      </div>
                      <div>
                        <p className="text-white font-semibold text-sm">Nutrition Guru</p>
                        <p className="text-white/80 text-xs">Unlocked 3 weeks ago</p>
                      </div>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-[var(--journal-muted)] mt-2 text-center">Complete challenges to unlock more achievements!</p>
              </div>

              <div className="bg-[var(--journal-bg)] rounded-2xl p-6">
                <h3 className="text-lg font-bold text-white mb-4">🎯 Next Milestones</h3>
                <div className="space-y-3 max-h-64 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-600 scrollbar-track-gray-800">
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 bg-[var(--journal-accent)] rounded-full flex items-center justify-center">
                      <i className="fas fa-target text-black text-xs"></i>
                    </div>
                    <div>
                      <p className="text-white font-semibold text-sm">10-Day Streak</p>
                      <p className="text-[var(--journal-muted)] text-xs">3 more days to go</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 bg-[var(--journal-accent)] rounded-full flex items-center justify-center">
                      <i className="fas fa-weight text-black text-xs"></i>
                    </div>
                    <div>
                      <p className="text-white font-semibold text-sm">120kg Deadlift</p>
                      <p className="text-[var(--journal-muted)] text-xs">5kg more to lift</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 bg-[var(--journal-accent)] rounded-full flex items-center justify-center">
                      <i className="fas fa-heart text-black text-xs"></i>
                    </div>
                    <div>
                      <p className="text-white font-semibold text-sm">Rest Day Master</p>
                      <p className="text-[var(--journal-muted)] text-xs">Take 2 rest days this week</p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 opacity-60">
                    <div className="w-8 h-8 bg-gray-600 rounded-full flex items-center justify-center">
                      <i className="fas fa-question text-[var(--journal-muted)] text-xs"></i>
                    </div>
                    <div>
                      <p className="text-[var(--journal-muted)] font-semibold text-sm">???</p>
                      <p className="text-[var(--journal-muted)] text-xs">Try different workouts to unlock</p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 opacity-60">
                    <div className="w-8 h-8 bg-gray-600 rounded-full flex items-center justify-center">
                      <i className="fas fa-question text-[var(--journal-muted)] text-xs"></i>
                    </div>
                    <div>
                      <p className="text-[var(--journal-muted)] font-semibold text-sm">???</p>
                      <p className="text-[var(--journal-muted)] text-xs">Complete cardio challenges</p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 opacity-60">
                    <div className="w-8 h-8 bg-gray-600 rounded-full flex items-center justify-center">
                      <i className="fas fa-question text-[var(--journal-muted)] text-xs"></i>
                    </div>
                    <div>
                      <p className="text-[var(--journal-muted)] font-semibold text-sm">???</p>
                      <p className="text-[var(--journal-muted)] text-xs">Focus on nutrition goals</p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 opacity-60">
                    <div className="w-8 h-8 bg-gray-600 rounded-full flex items-center justify-center">
                      <i className="fas fa-question text-[var(--journal-muted)] text-xs"></i>
                    </div>
                    <div>
                      <p className="text-[var(--journal-muted)] font-semibold text-sm">???</p>
                      <p className="text-[var(--journal-muted)] text-xs">Try morning workouts</p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 opacity-60">
                    <div className="w-8 h-8 bg-gray-600 rounded-full flex items-center justify-center">
                      <i className="fas fa-question text-[var(--journal-muted)] text-xs"></i>
                    </div>
                    <div>
                      <p className="text-[var(--journal-muted)] font-semibold text-sm">???</p>
                      <p className="text-[var(--journal-muted)] text-xs">Improve form and technique</p>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-[var(--journal-muted)] mt-2 text-center">Keep pushing to unlock these achievements!</p>
              </div>
            </div>
          )}
        </main>
    </div>
  );
};

// ErrorBoundary class for catching errors in Stats tab

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Error in Stats tab:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return <div className="text-red-500 p-4">An error occurred in the Stats tab. Please contact support.<br/>{this.state.error && this.state.error.toString()}</div>;
    }
    return this.props.children;
  }
}

function StatsTabContent({ profileData }) {
  if (!profileData) {
    return <div className="text-white">No profile data available.</div>;
  }
  // Helper to safely render any value (string, number, or fallback for object)
  function safeDisplay(val) {
    if (val == null) return 'N/A';
    if (typeof val === 'string' || typeof val === 'number') return val;
    if (typeof val === 'object') {
      // Try to display value or fallback to JSON
      if ('value' in val) return val.value;
      if ('display' in val) return val.display;
      if ('unit' in val && 'value' in val) return `${val.value} ${val.unit}`;
      return JSON.stringify(val);
    }
    return String(val);
  }
  return (
    <div className="grid md:grid-cols-3 gap-6">
      <div className="bg-[var(--journal-bg)] rounded-2xl p-6">
        <h3 className="text-lg font-bold text-white mb-4">Weekly Progress</h3>
        <div className="space-y-3">
          <div className="flex justify-between">
            <span className="text-[var(--journal-muted)]">Mon</span>
            <div className="w-20 bg-gray-700 rounded-full h-2">
              <div className="bg-[var(--journal-accent)] h-2 rounded-full" style={{ width: '80%' }}></div>
            </div>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--journal-muted)]">Tue</span>
            <div className="w-20 bg-gray-700 rounded-full h-2">
              <div className="bg-[var(--journal-accent)] h-2 rounded-full" style={{ width: '60%' }}></div>
            </div>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--journal-muted)]">Wed</span>
            <div className="w-20 bg-gray-700 rounded-full h-2">
              <div className="bg-[var(--journal-accent)] h-2 rounded-full" style={{ width: '90%' }}></div>
            </div>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--journal-muted)]">Thu</span>
            <div className="w-20 bg-gray-700 rounded-full h-2">
              <div className="bg-[var(--journal-accent)] h-2 rounded-full" style={{ width: '70%' }}></div>
            </div>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--journal-muted)]">Fri</span>
            <div className="w-20 bg-gray-700 rounded-full h-2">
              <div className="bg-[var(--journal-accent)] h-2 rounded-full" style={{ width: '85%' }}></div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-[var(--journal-bg)] rounded-2xl p-6">
        <h3 className="text-lg font-bold text-white mb-4">Body Metrics</h3>
        <div className="space-y-4">
          <div>
            <span className="text-[var(--journal-muted)] text-sm">Weight</span>
            <p className="text-2xl font-bold text-[var(--journal-accent)]">{safeDisplay(profileData.weight)} kg</p>
          </div>
          <div>
            <span className="text-[var(--journal-muted)] text-sm">Height</span>
            <p className="text-2xl font-bold text-[var(--journal-accent)]">{safeDisplay(profileData.height)} cm</p>
          </div>
          <div>
            <span className="text-[var(--journal-muted)] text-sm">BMI</span>
            <p className="text-2xl font-bold text-[var(--journal-accent)]">24.5</p>
          </div>
        </div>
      </div>

      <div className="bg-[var(--journal-bg)] rounded-2xl p-6">
        <h3 className="text-lg font-bold text-white mb-4">Performance</h3>
        <div className="space-y-4">
          <div>
            <span className="text-[var(--journal-muted)] text-sm">Max Bench Press</span>
            <p className="text-2xl font-bold text-[var(--journal-accent)]">{safeDisplay(profileData.maxBench)} lbs</p>
          </div>
          <div>
            <span className="text-[var(--journal-muted)] text-sm">Max Squat</span>
            <p className="text-2xl font-bold text-[var(--journal-accent)]">{safeDisplay(profileData.maxSquat)} lbs</p>
          </div>
          <div>
            <span className="text-[var(--journal-muted)] text-sm">5K Time</span>
            <p className="text-2xl font-bold text-[var(--journal-accent)]">{safeDisplay(profileData.fiveKTime)}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Profile;
