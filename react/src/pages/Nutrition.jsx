import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCamera } from 'react-icons/fi';
import JournalLayout from '../components/JournalLayout';
import JournalDialog from '../components/JournalDialog';
import NutritionCarousel from '../components/NutritionCarousel';
import Spinner from '../components/Spinner';
import ApiService from '../utils/api';
import '../components/NutritionCarousel.css';

const Nutrition = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isLogging, setIsLogging] = useState(false);
  const [logFeedback, setLogFeedback] = useState(null);

  // Add state for daily intake stats
  const [dailyIntake, setDailyIntake] = useState(null);
  const [intakeFailed, setIntakeFailed] = useState(false);
  const [planFailed, setPlanFailed] = useState(false);
  const [generationFailed, setGenerationFailed] = useState(false);

  // Add state for AI meal plan from database
  const [aiMealPlan, setAiMealPlan] = useState(null);
  const [loadingMealPlan, setLoadingMealPlan] = useState(true);

  // Plan History State
  const [planHistory, setPlanHistory] = useState([]);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyFailed, setHistoryFailed] = useState(false);

  // Place this at the top level inside Nutrition component, after useState declarations:
  const fetchAiMealPlan = async () => {
    setLoadingMealPlan(true);
    setPlanFailed(false);
    try {
      console.log('🔍 Fetching AI meal plan...');
      const response = await ApiService.getLatestAiPlan();
      console.log('📊 AI meal plan data:', response);
      if (response.success && response.data) {
        console.log('✅ Setting AI meal plan');
        setAiMealPlan(response.data);
      } else {
        console.log('❌ No AI meal plan data or success is false');
      }
    } catch (error) {
      if (error.status !== 404) setPlanFailed(true);
      console.error('❌ Error fetching AI meal plan:', error);
    } finally {
      setLoadingMealPlan(false);
    }
  };

  // Fetch real nutrition plan history from database
  const fetchPlanHistory = async () => {
    setLoadingHistory(true);
    setHistoryFailed(false);
    try {
      console.log('🔍 Fetching real plan history...');
      const response = await ApiService.getPlanHistory();
      console.log('📊 Real plan history data:', response);
      if (response.success && response.data && Array.isArray(response.data)) {
        console.log('✅ Setting real plan history:', response.data.length, 'plans found');
        setPlanHistory(response.data);
      } else {
        console.log('❌ No real data in response');
        setPlanHistory([]);
      }
    } catch (error) {
      setHistoryFailed(true);
      console.error('❌ Error fetching plan history:', error);
      setPlanHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  // Show real plan history modal
  const handleShowHistory = async () => {
    setShowHistoryModal(true);
    await fetchPlanHistory();
  };

  React.useEffect(() => {
    // Fetch latest AI meal plan
    fetchAiMealPlan();
    
    const fetchUserData = async () => {
      setLoading(true);
      setError(null);
      try {
        if (!ApiService.isAuthenticated()) {
          window.location.href = '/login';
          return;
        }
        const user = await ApiService.getProfile();
        if (!user || (!user._id && !user.id)) {
          console.error('Invalid profile data structure:', user);
          throw new Error('Could not retrieve user profile data');
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchUserData();
  }, []);

  // Add useEffect to fetch daily intake stats
  React.useEffect(() => {
    const fetchDailyIntake = async () => {
      try {
        if (!ApiService.isAuthenticated()) {
          return;
        }
        const response = await ApiService.getDailyIntake();
        if (response.success) {
          setDailyIntake(response.data);
        } else {
          setIntakeFailed(true);
        }
      } catch (error) {
        setIntakeFailed(true);
        console.error('Error fetching daily intake:', error);
      }
    };
    fetchDailyIntake();
  }, []);

  // Add useEffect to fetch plan history on component mount
  React.useEffect(() => {
    fetchPlanHistory();
  }, []);

  const [selectedTags, setSelectedTags] = useState({
    goal: [],
    condition: [],
    lifestyle: []
  });
  const [customInput, setCustomInput] = useState('');
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [currentDay, setCurrentDay] = useState(1);
  const [selectedDays, setSelectedDays] = useState(7);
  const [dietPlan, setDietPlan] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [foodAnalysis, setFoodAnalysis] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [uploadedImage, setUploadedImage] = useState(null);
  const [analysisError, setAnalysisError] = useState(null);


  const carouselItems = [
    {
      title: "Salmon",
      subtitle: "Rich in Omega-3",
      image: "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=300&h=200&fit=crop",
      nutrients: ["Omega-3 Fatty Acids", "Vitamin D", "Vitamin B12", "Protein"],
      benefits: "Supports heart health, brain function, and reduces inflammation. Essential for strong bones and muscle growth.",
      description: "A powerhouse of nutrition that helps maintain heart health and cognitive function."
    },
    {
      title: "Spinach",
      subtitle: "Leafy Green Superfood",
      image: "https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=300&h=200&fit=crop",
      nutrients: ["Iron", "Vitamin K", "Vitamin C", "Folate"],
      benefits: "Enhances bone health, improves eye health, and supports immune system.",
      description: "Packed with iron and vitamins for optimal blood health and immune function."
    },
    {
      title: "Greek Yogurt",
      subtitle: "Protein-Rich Probiotic",
      image: "https://images.unsplash.com/photo-1488477181946-6428a0291777?w=300&h=200&fit=crop",
      nutrients: ["Protein", "Calcium", "Probiotics", "Vitamin B12"],
      benefits: "Supports gut health, bone strength, and muscle recovery.",
      description: "Perfect for digestive health and muscle maintenance with beneficial probiotics."
    },
    {
      title: "Sweet Potatoes",
      subtitle: "Complex Carbohydrate",
      image: "https://images.unsplash.com/photo-1585939268339-0335c069b4c6?w=300&h=200&fit=crop",
      nutrients: ["Beta Carotene", "Vitamin C", "Potassium", "Fiber"],
      benefits: "Promotes eye health, supports immune system, and aids digestion.",
      description: "Natural source of energy with powerful antioxidant properties."
    },
    {
      title: "Blueberries",
      subtitle: "Antioxidant Powerhouse",
      image: "https://images.unsplash.com/photo-1498557850523-fd3d118b962e?w=300&h=200&fit=crop",
      nutrients: ["Antioxidants", "Vitamin K", "Vitamin C", "Fiber"],
      benefits: "Improves memory, fights aging, and supports brain health.",
      description: "Small but mighty berries that boost brain function and heart health."
    },
    {
      title: "Quinoa",
      subtitle: "Complete Protein Grain",
      image: "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=300&h=200&fit=crop",
      nutrients: ["Complete Protein", "Iron", "Fiber", "Magnesium"],
      benefits: "Supports muscle growth, provides sustained energy, and aids digestion.",
      description: "Ancient grain that provides all essential amino acids and sustained energy."
    }
  ];

  const goalOptions = [
    'Weight Loss', 'Muscle Gain', 'Maintain Energy', 'Improve Sleep', 'Balanced Diet'
  ];

  const conditionOptions = [
    'Bone Health', 'Eye Health', 'Heart Health', 'Diabetes Friendly', 
    'Senior Wellness', 'PCOS Support', 'Thyroid Support', 'Joint Pain'
  ];

  const lifestyleOptions = [
    'Vegetarian', 'Vegan', 'High Protein', 'Gluten-Free', 'Intermittent Fasting'
  ];

  const toggleTag = (category, value) => {
    setSelectedTags(prev => {
      const currentTags = prev[category];
      if (currentTags.includes(value)) {
        return {
          ...prev,
          [category]: currentTags.filter(tag => tag !== value)
        };
      } else {
        return {
          ...prev,
          [category]: [...currentTags, value]
        };
      }
    });
  };

  const addCustomTag = () => {
    if (customInput.trim()) {
      setSelectedTags(prev => ({
        ...prev,
        lifestyle: [...prev.lifestyle, customInput.trim()]
      }));
      setCustomInput('');
    }
  };

  const removeTag = (category, value) => {
    setSelectedTags(prev => ({
      ...prev,
      [category]: prev[category].filter(tag => tag !== value)
    }));
  };

  const clearAllTags = () => {
    setSelectedTags({
      goal: [],
      condition: [],
      lifestyle: []
    });
    setCustomInput('');
  };

  const generateNutritionPlan = async () => {
    setGenerationFailed(false);
    setIsGenerating(true);
    try {
      const token = localStorage.getItem('fitlife_token');
      if (!token) {
        return;
      }

      // Map frontend values to backend enum values
      const goalMapping = {
        'Weight Loss': 'weight-loss',
        'Muscle Gain': 'muscle-gain',
        'Maintain Energy': 'maintenance',
        'Improve Sleep': 'health',
        'Balanced Diet': 'health'
      };

      const restrictionMapping = {
        'Vegetarian': 'vegetarian',
        'Vegan': 'vegan',
        'High Protein': 'vegetarian', // Map to vegetarian since high-protein isn't in enum
        'Gluten-Free': 'gluten-free',
        'Intermittent Fasting': 'vegetarian' // Map to vegetarian since intermittent-fasting isn't in enum
      };

      // Calculate target calories based on selected goals
      const calculateTargetCalories = (goals) => {
        let baseCalories = 2000; // Default base calories
        
        if (goals.includes('Weight Loss')) {
          baseCalories = 1500; // Reduced calories for weight loss
        } else if (goals.includes('Muscle Gain')) {
          baseCalories = 2500; // Increased calories for muscle gain
        } else if (goals.includes('Maintain Energy')) {
          baseCalories = 2200; // Slightly higher for energy maintenance
        } else if (goals.includes('Balanced Diet')) {
          baseCalories = 2000; // Standard balanced diet
        }
        
        // Adjust based on lifestyle preferences
        if (goals.includes('High Protein')) {
          baseCalories += 200; // Extra calories for high protein diet
        }
        
        return baseCalories;
      };

      // Calculate protein target based on goals (higher protein for fitness goals)
      const calculateProteinTarget = (goals, targetCalories) => {
        let proteinPercentage = 25; // Default 25% protein for balanced nutrition
        
        if (goals.includes('Muscle Gain') || goals.includes('High Protein')) {
          proteinPercentage = 35; // Higher protein for muscle gain
        } else if (goals.includes('Weight Loss')) {
          proteinPercentage = 30; // Higher protein for weight loss to preserve muscle
        }
        
        return Math.round((proteinPercentage / 100) * targetCalories / 4);
      };

      const targetCalories = calculateTargetCalories(selectedTags.goal);

      // Prepare the data for AI nutrition plan generation
      const planData = {
        goal: goalMapping[selectedTags.goal[0]] || 'maintenance', // Map to valid enum value
        dietaryRestrictions: selectedTags.lifestyle.map(restriction => 
          restrictionMapping[restriction] || 'vegetarian'
        ).filter(Boolean), // Filter out any undefined values
        targetCalories: targetCalories, // Dynamic calories based on user preferences
        mealCount: 5, // breakfast, lunch, dinner, 2 snacks
        selectedDays: selectedDays // Number of days to generate
      };

      // Use the backend API that automatically saves to database
      const result = await ApiService.generateNutritionPlan(planData);
      
      console.log('🔍 Backend response:', result);
      console.log('📊 Daily plans received:', result.data?.recommendation?.dailyPlans);
      
      if (result.success) {
        // Create a plan object for display using the new AI-generated structure
        const proteinTarget = calculateProteinTarget(selectedTags.goal, targetCalories);
        
        // Use the AI-generated daily plans directly
        const plan = {
          summary: {
            totalDays: result.data.daysCount || selectedDays,
            dailyCalories: result.data.recommendation.targetCalories,
            macroBreakdown: {
              protein: proteinTarget,
              carbs: Math.round((result.data.recommendation.macroSplit.carbohydrates / 100) * result.data.recommendation.targetCalories / 4),
              fats: Math.round((result.data.recommendation.macroSplit.fats / 100) * result.data.recommendation.targetCalories / 9)
            }
          },
          mealPlan: result.data.recommendation.dailyPlans || generateDynamicMealPlan(
            result.data.recommendation.targetCalories,
            result.data.recommendation.macroSplit,
            result.data.daysCount || selectedDays
          ),
          shoppingList: {
            proteins: ['Chicken breast', 'Salmon', 'Greek yogurt', 'Protein powder'],
            vegetables: ['Broccoli', 'Spinach', 'Sweet potato'],
            fruits: ['Banana', 'Apple', 'Mixed berries'],
            grains: ['Oatmeal', 'Quinoa'],
            dairy: ['Greek yogurt'],
            pantry: ['Almonds', 'Olive oil', 'Peanut butter', 'Lemon']
          }
        };

        setDietPlan(plan);
        setCurrentDay(1); // Reset to day 1 when showing new plan
        setShowResultsModal(true);
        
        // Refresh the AI meal plan from database after generating new plan
        await fetchAiMealPlan();
      } else {
        throw new Error(result.error || 'Plan generation failed');
      }
    } catch (error) {
      setGenerationFailed(true);
      console.error('Error generating nutrition plan:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  const changeMealDay = (direction) => {
    setCurrentDay(prev => {
      const newDay = prev + direction;
      const maxDays = dietPlan?.summary?.totalDays || selectedDays;
      console.log('🔍 Changing meal day:', { prev, direction, newDay, maxDays, selectedDays });
      return Math.max(1, Math.min(maxDays, newDay));
    });
  };

  const handleImageUpload = (event) => {
    const file = event.target.files[0];
    if (!file?.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      setUploadedImage(reader.result);
      setAnalysisError(null);
      setFoodAnalysis(null);
      setLogFeedback(null);
    };
    reader.readAsDataURL(file);
  };

  const analyzeFood = async () => {
    if (!uploadedImage) return;
    setIsAnalyzing(true);
    setFoodAnalysis(null);
    setAnalysisError(null);
    setLogFeedback(null);
    try {
      const result = await ApiService.analyzeFoodImage({ imageBase64: uploadedImage.split(',')[1] });
      if (!result.success) throw new Error(result.error);
      const { name, nutrients } = result.data.foodItem;
      setFoodAnalysis({ foodName: name, nutrients });
    } catch (error) {
      setAnalysisError(error.message || 'Failed to analyze food. Please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const logFood = async (section, foodName, nutrients, mealType) => {
    setIsLogging(true);
    setLogFeedback({ section, message: 'Logging food…' });
    try {
      const result = await ApiService.addFoodToIntake({ foodName, nutrients, mealType });
      if (!result.success || !result.data?.dailyIntake) throw new Error('Food log was not confirmed');
      setDailyIntake(result.data.dailyIntake);
      setIntakeFailed(false);
      setLogFeedback({ section, message: `Logged ${foodName}.` });
    } catch {
      setLogFeedback({ section, message: 'Could not log food. Please try again.' });
    } finally {
      setIsLogging(false);
    }
  };

  const renderLogStatus = (section) => (
    <p role="status" className="mt-2 text-sm text-gray-200">
      {logFeedback?.section === section ? logFeedback.message : ''}
    </p>
  );

  // Generate dynamic meal plan for any number of days
  const generateDynamicMealPlan = (targetCalories, macroSplit, daysCount) => {
    const mealPlan = {};
    
    // Meal templates with variety
    const breakfastTemplates = [
      {
        name: 'Protein Oatmeal Bowl',
        ingredients: ['Oatmeal', 'Banana', 'Almonds', 'Protein Powder'],
        instructions: 'Cook oatmeal with water, add protein powder, top with sliced banana and almonds'
      },
      {
        name: 'Protein Pancakes',
        ingredients: ['Egg Whites', 'Flour', 'Banana', 'Chia Seeds'],
        instructions: 'Mix egg whites, flour, banana, and chia seeds. Cook pancakes on a non-stick pan.'
      },
      {
        name: 'Avocado Toast with Egg',
        ingredients: ['Avocado', 'Egg Whites', 'Whole Wheat Bread', 'Spinach'],
        instructions: 'Toast bread, spread avocado, top with egg whites and spinach.'
      },
      {
        name: 'Greek Yogurt Parfait',
        ingredients: ['Greek Yogurt', 'Granola', 'Strawberries', 'Honey'],
        instructions: 'Layer Greek yogurt, granola, strawberries, and honey in a glass.'
      },
      {
        name: 'Scrambled Eggs with Spinach',
        ingredients: ['Eggs', 'Spinach', 'Whole Wheat Toast', 'Butter'],
        instructions: 'Scramble eggs with spinach, serve with buttered toast.'
      },
      {
        name: 'Smoothie Bowl',
        ingredients: ['Frozen Berries', 'Banana', 'Almond Milk', 'Chia Seeds'],
        instructions: 'Blend frozen berries, banana, and almond milk, top with chia seeds.'
      },
      {
        name: 'Breakfast Burrito',
        ingredients: ['Eggs', 'Tortilla', 'Black Beans', 'Salsa'],
        instructions: 'Scramble eggs, wrap with black beans and salsa in tortilla.'
      },
      {
        name: 'Protein French Toast',
        ingredients: ['Whole Wheat Bread', 'Eggs', 'Protein Powder', 'Cinnamon'],
        instructions: 'Dip bread in egg mixture with protein powder, cook until golden.'
      }
    ];

    const lunchTemplates = [
      {
        name: 'Grilled Chicken Quinoa Bowl',
        ingredients: ['Chicken Breast', 'Quinoa', 'Broccoli', 'Olive Oil'],
        instructions: 'Grill chicken, cook quinoa, steam broccoli, combine with olive oil'
      },
      {
        name: 'Grilled Tofu Stir Fry',
        ingredients: ['Tofu', 'Broccoli', 'Carrots', 'Soy Sauce'],
        instructions: 'Grill tofu, stir fry broccoli and carrots with soy sauce.'
      },
      {
        name: 'Quinoa Chickpea Salad',
        ingredients: ['Quinoa', 'Chickpeas', 'Tomatoes', 'Olive Oil'],
        instructions: 'Cook quinoa, mix with chickpeas, tomatoes, and olive oil.'
      },
      {
        name: 'Mediterranean Quinoa Bowl',
        ingredients: ['Quinoa', 'Cucumber', 'Tomatoes', 'Feta Cheese'],
        instructions: 'Cook quinoa, mix with cucumber, tomatoes, and feta cheese.'
      },
      {
        name: 'Turkey and Avocado Wrap',
        ingredients: ['Turkey Breast', 'Avocado', 'Tortilla', 'Lettuce'],
        instructions: 'Wrap turkey, avocado, and lettuce in tortilla.'
      },
      {
        name: 'Grilled Shrimp Salad',
        ingredients: ['Shrimp', 'Mixed Greens', 'Cherry Tomatoes', 'Balsamic Vinaigrette'],
        instructions: 'Grill shrimp, toss with mixed greens, tomatoes, and vinaigrette.'
      },
      {
        name: 'Mediterranean Pasta Salad',
        ingredients: ['Whole Wheat Pasta', 'Cherry Tomatoes', 'Olives', 'Feta Cheese'],
        instructions: 'Cook pasta, mix with tomatoes, olives, and feta cheese.'
      },
      {
        name: 'Chicken Caesar Salad',
        ingredients: ['Chicken Breast', 'Romaine Lettuce', 'Caesar Dressing', 'Parmesan Cheese'],
        instructions: 'Grill chicken, toss with romaine lettuce, Caesar dressing, and parmesan.'
      }
    ];

    const dinnerTemplates = [
      {
        name: 'Salmon with Sweet Potato',
        ingredients: ['Salmon', 'Sweet Potato', 'Spinach', 'Lemon'],
        instructions: 'Bake salmon with lemon, roast sweet potato, sauté spinach'
      },
      {
        name: 'Beef and Broccoli Stir Fry',
        ingredients: ['Beef Sirloin', 'Broccoli', 'Carrots', 'Soy Sauce'],
        instructions: 'Stir fry beef, broccoli, and carrots with soy sauce.'
      },
      {
        name: 'Grilled Salmon with Asparagus',
        ingredients: ['Salmon', 'Asparagus', 'Lemon', 'Olive Oil'],
        instructions: 'Grill salmon with lemon, roast asparagus with olive oil.'
      },
      {
        name: 'Baked Chicken with Sweet Potato',
        ingredients: ['Chicken Breast', 'Sweet Potato', 'Green Beans', 'Olive Oil'],
        instructions: 'Bake chicken, roast sweet potato and green beans with olive oil.'
      },
      {
        name: 'Beef Stir Fry with Rice',
        ingredients: ['Beef Strips', 'Brown Rice', 'Bell Peppers', 'Soy Sauce'],
        instructions: 'Stir fry beef with bell peppers, serve over brown rice with soy sauce.'
      },
      {
        name: 'Grilled Tuna with Vegetables',
        ingredients: ['Tuna Steak', 'Zucchini', 'Bell Peppers', 'Olive Oil'],
        instructions: 'Grill tuna, roast vegetables with olive oil.'
      },
      {
        name: 'Chicken Tikka Masala',
        ingredients: ['Chicken Breast', 'Coconut Milk', 'Tomatoes', 'Spices'],
        instructions: 'Cook chicken in coconut milk with tomatoes and spices.'
      },
      {
        name: 'Vegetarian Buddha Bowl',
        ingredients: ['Quinoa', 'Sweet Potato', 'Kale', 'Tahini Dressing'],
        instructions: 'Cook quinoa and sweet potato, serve with kale and tahini dressing.'
      }
    ];

    const snackTemplates = [
      {
        name: 'Greek Yogurt with Berries',
        ingredients: ['Greek Yogurt', 'Mixed Berries'],
        instructions: 'Mix Greek yogurt with fresh berries'
      },
      {
        name: 'Apple with Peanut Butter',
        ingredients: ['Apple', 'Peanut Butter'],
        instructions: 'Slice apple and serve with peanut butter'
      },
      {
        name: 'Hummus with Veggies',
        ingredients: ['Hummus', 'Carrots', 'Celery'],
        instructions: 'Mix hummus with carrots and celery.'
      },
      {
        name: 'Apple with Almond Butter',
        ingredients: ['Apple', 'Almond Butter'],
        instructions: 'Slice apple and serve with almond butter.'
      },
      {
        name: 'Greek Yogurt with Honey',
        ingredients: ['Greek Yogurt', 'Honey'],
        instructions: 'Mix Greek yogurt with honey.'
      },
      {
        name: 'Apple with Cinnamon',
        ingredients: ['Apple', 'Cinnamon'],
        instructions: 'Slice apple and sprinkle cinnamon.'
      },
      {
        name: 'Trail Mix',
        ingredients: ['Almonds', 'Raisins', 'Dark Chocolate'],
        instructions: 'Mix almonds, raisins, and dark chocolate pieces.'
      },
      {
        name: 'Cottage Cheese with Pineapple',
        ingredients: ['Cottage Cheese', 'Pineapple'],
        instructions: 'Mix cottage cheese with fresh pineapple chunks.'
      },
      {
        name: 'Protein Shake',
        ingredients: ['Protein Powder', 'Almond Milk', 'Banana'],
        instructions: 'Blend protein powder with almond milk and banana.'
      },
      {
        name: 'Celery with Peanut Butter',
        ingredients: ['Celery', 'Peanut Butter'],
        instructions: 'Spread peanut butter on celery stalks.'
      }
    ];

    // Generate meals for each day
    for (let day = 1; day <= daysCount; day++) {
      const breakfastIndex = (day - 1) % breakfastTemplates.length;
      const lunchIndex = (day - 1) % lunchTemplates.length;
      const dinnerIndex = (day - 1) % dinnerTemplates.length;
      const snack1Index = (day - 1) % snackTemplates.length;
      const snack2Index = (day + 2) % snackTemplates.length; // Different snack

      const breakfast = breakfastTemplates[breakfastIndex];
      const lunch = lunchTemplates[lunchIndex];
      const dinner = dinnerTemplates[dinnerIndex];
      const snack1 = snackTemplates[snack1Index];
      const snack2 = snackTemplates[snack2Index];

      mealPlan[`day${day}`] = {
        breakfast: {
          name: breakfast.name,
          calories: targetCalories * 0.25,
          protein: Math.round((macroSplit.protein / 100) * targetCalories * 0.25 / 4),
          carbs: Math.round((macroSplit.carbohydrates / 100) * targetCalories * 0.25 / 4),
          fats: Math.round((macroSplit.fats / 100) * targetCalories * 0.25 / 9),
          ingredients: breakfast.ingredients,
          instructions: breakfast.instructions
        },
        lunch: {
          name: lunch.name,
          calories: targetCalories * 0.35,
          protein: Math.round((macroSplit.protein / 100) * targetCalories * 0.35 / 4),
          carbs: Math.round((macroSplit.carbohydrates / 100) * targetCalories * 0.35 / 4),
          fats: Math.round((macroSplit.fats / 100) * targetCalories * 0.35 / 9),
          ingredients: lunch.ingredients,
          instructions: lunch.instructions
        },
        dinner: {
          name: dinner.name,
          calories: targetCalories * 0.30,
          protein: Math.round((macroSplit.protein / 100) * targetCalories * 0.30 / 4),
          carbs: Math.round((macroSplit.carbohydrates / 100) * targetCalories * 0.30 / 4),
          fats: Math.round((macroSplit.fats / 100) * targetCalories * 0.30 / 9),
          ingredients: dinner.ingredients,
          instructions: dinner.instructions
        },
        snack1: {
          name: snack1.name,
          calories: targetCalories * 0.05,
          protein: Math.round((macroSplit.protein / 100) * targetCalories * 0.05 / 4),
          carbs: Math.round((macroSplit.carbohydrates / 100) * targetCalories * 0.05 / 4),
          fats: Math.round((macroSplit.fats / 100) * targetCalories * 0.05 / 9),
          ingredients: snack1.ingredients,
          instructions: snack1.instructions
        },
        snack2: {
          name: snack2.name,
          calories: targetCalories * 0.05,
          protein: Math.round((macroSplit.protein / 100) * targetCalories * 0.05 / 4),
          carbs: Math.round((macroSplit.carbohydrates / 100) * targetCalories * 0.05 / 4),
          fats: Math.round((macroSplit.fats / 100) * targetCalories * 0.05 / 9),
          ingredients: snack2.ingredients,
          instructions: snack2.instructions
        }
      };
    }

    return mealPlan;
  };

  // Transform AI meal plan to diet plan format for display
  const transformAiMealPlanToDietPlan = (plan) => {
    // Handle different plan formats
    if (plan.mealPlan) {
      // If plan already has mealPlan structure, return as is
      return plan;
    }
    
    // If plan has recommendation structure (from AI), transform it
    if (plan.recommendation) {
      const proteinTarget = Math.round((plan.recommendation.macroSplit?.protein || 25) / 100 * plan.recommendation.targetCalories / 4);
      const daysCount = plan.daysCount || 7;
      
      return {
        summary: {
          totalDays: daysCount,
          dailyCalories: plan.recommendation.targetCalories,
          macroBreakdown: {
            protein: proteinTarget,
            carbs: Math.round((plan.recommendation.macroSplit?.carbohydrates || 40) / 100 * plan.recommendation.targetCalories / 4),
            fats: Math.round((plan.recommendation.macroSplit?.fats || 30) / 100 * plan.recommendation.targetCalories / 9)
          }
        },
        mealPlan: plan.recommendation.dailyPlans || generateDynamicMealPlan(
          plan.recommendation.targetCalories,
          plan.recommendation.macroSplit || { protein: 25, carbohydrates: 40, fats: 35 },
          daysCount
        ),
        shoppingList: {
          proteins: ['Chicken Breast', 'Salmon', 'Eggs', 'Tofu', 'Turkey Breast'],
          vegetables: ['Broccoli', 'Spinach', 'Sweet Potato', 'Asparagus', 'Bell Peppers'],
          fruits: ['Banana', 'Mixed Berries', 'Apple', 'Pineapple'],
          grains: ['Oatmeal', 'Quinoa', 'Whole Wheat Bread', 'Brown Rice'],
          dairy: ['Greek yogurt', 'Cottage Cheese', 'Feta Cheese'],
          pantry: ['Almonds', 'Olive oil', 'Peanut butter', 'Lemon', 'Honey', 'Chia Seeds']
        }
      };
    }
    
    // Default fallback for basic plan structure
    const daysCount = plan.daysCount || 7;
    return {
      summary: {
        totalDays: daysCount,
        dailyCalories: plan.targetCalories || 2000,
        macroBreakdown: {
          protein: Math.round((plan.macroSplit?.protein || 25) / 100 * (plan.targetCalories || 2000) / 4),
          carbs: Math.round((plan.macroSplit?.carbohydrates || 40) / 100 * (plan.targetCalories || 2000) / 4),
          fats: Math.round((plan.macroSplit?.fats || 35) / 100 * (plan.targetCalories || 2000) / 9)
        }
      },
      mealPlan: generateDynamicMealPlan(
        plan.targetCalories || 2000,
        plan.macroSplit || { protein: 25, carbohydrates: 40, fats: 35 },
        daysCount
      ),
      shoppingList: {
        proteins: ['Chicken Breast', 'Salmon', 'Eggs', 'Tofu', 'Turkey Breast'],
        vegetables: ['Broccoli', 'Spinach', 'Sweet Potato', 'Asparagus', 'Bell Peppers'],
        fruits: ['Banana', 'Mixed Berries', 'Apple', 'Pineapple'],
        grains: ['Oatmeal', 'Quinoa', 'Whole Wheat Bread', 'Brown Rice'],
        dairy: ['Greek yogurt', 'Cottage Cheese', 'Feta Cheese'],
        pantry: ['Almonds', 'Olive oil', 'Peanut butter', 'Lemon', 'Honey', 'Chia Seeds']
      }
    };
  };

  const todaysPlan = dietPlan?.mealPlan?.[`day${currentDay}`];
  const allTags = [
    ...selectedTags.goal,
    ...selectedTags.condition,
    ...selectedTags.lifestyle
  ];

  if (loading) {
    return (
      <div className="bg-[var(--journal-panel)] min-h-screen flex items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-4 text-center bg-[var(--journal-panel)]">
        <div role="alert" className="p-4 mb-4 text-red-200 bg-red-900/30 rounded-lg">
          <i className="text-2xl fas fa-exclamation-triangle"></i>
          <p className="mt-2">{error}</p>
        </div>
        <button 
          onClick={() => window.location.reload()}
          className="px-4 py-2 text-white bg-[var(--journal-accent)] rounded-lg hover:bg-[var(--journal-accent)] transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="journal-app">
      <JournalLayout title="Today’s nutrition" description="Log what you eat and see how it adds up against your daily targets."
        sections={[["saved-meals", "Saved meals"], ["food-photo", "Log from a photo"], ["meal-planner", "Build a meal plan"]]}>
        <div className="nutrition-overview">
          <section id="saved-meals" tabIndex={-1} className="journal-panel" aria-labelledby="saved-meals-title">
            <div className="journal-section-heading"><h2 id="saved-meals-title">Saved meals</h2></div>
            {loadingMealPlan ? (
              <p className="journal-empty" role="status">Loading your meal plan…</p>
            ) : planFailed ? (
              <div className="journal-empty">
                <p role="alert">Could not load your saved meals.</p>
                <button type="button" className="journal-secondary" onClick={fetchAiMealPlan}>Retry</button>
              </div>
            ) : aiMealPlan ? (
              <div className="space-y-4">
                {/* Today's Meals */}
                <div>
                  <p className="journal-muted mb-3">From your latest meal plan</p>
                  {aiMealPlan.meals?.[0]?.meals?.length > 0 ? (
                    <div className="meal-ledger">
                      {aiMealPlan.meals[0].meals.filter(Boolean).map((meal, index) => (
                        <div key={meal._id ?? index} className="meal-entry">
                          <div>
                            <p className="meal-kind">{meal.type}</p>
                            <strong>{meal.name}</strong>
                            <p className="journal-muted text-sm">{meal.totalNutrients?.calories ?? 'Unknown'} calories</p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Log ${meal.name}`}
                            disabled={isLogging || !Number.isFinite(meal.totalNutrients?.calories)}
                            onClick={() => logFood('plan', meal.name, meal.totalNutrients, meal.type)}
                            className="journal-action"
                          >
                            Log meal
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-300">No saved meals in this plan. Generate a new plan to log its meals.</p>
                  )}
                  {renderLogStatus('plan')}
                </div>

                <details className="meal-details">
                  <summary>Plan targets and meal timing</summary>
                <div className="py-4">
                  <h3 className="text-md font-semibold text-[var(--journal-accent)] mb-3">Plan targets</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="text-center">
                      <p className="text-xs text-gray-400">Target Calories</p>
                      <p className="text-sm font-bold text-[var(--journal-accent)]">{aiMealPlan.targetCalories ? Math.round(aiMealPlan.targetCalories) : 2000}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-xs text-gray-400">Protein</p>
                      <p className="text-sm font-bold text-[var(--journal-accent)]">{aiMealPlan.macroSplit?.protein ? `${Math.round((aiMealPlan.macroSplit.protein / 100) * aiMealPlan.targetCalories / 4)}g` : `${Math.round((25 / 100) * (aiMealPlan.targetCalories || 2000) / 4)}g`}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-xs text-gray-400">Carbs</p>
                      <p className="text-sm font-bold text-[var(--journal-accent)]">{aiMealPlan.macroSplit?.carbohydrates ? `${Math.round((aiMealPlan.macroSplit.carbohydrates / 100) * aiMealPlan.targetCalories / 4)}g` : '250g'}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-xs text-gray-400">Fats</p>
                      <p className="text-sm font-bold text-[var(--journal-accent)]">{aiMealPlan.macroSplit?.fats ? `${Math.round((aiMealPlan.macroSplit.fats / 100) * aiMealPlan.targetCalories / 9)}g` : '65g'}</p>
                    </div>
                  </div>
                </div>

                {/* Meal Timing Tips */}
                <div className="py-4">
                  <h3 className="text-md font-semibold text-[var(--journal-accent)] mb-3">Suggested meal timing</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs text-[var(--journal-accent)] font-medium">7:00 AM</span>
                        <span className="text-xs text-gray-300">Breakfast - Start your day with protein and complex carbs</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className="text-xs text-[var(--journal-accent)] font-medium">10:00 AM</span>
                        <span className="text-xs text-gray-300">Morning Snack - Keep energy levels stable</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className="text-xs text-[var(--journal-accent)] font-medium">12:30 PM</span>
                        <span className="text-xs text-gray-300">Lunch - Balanced meal with lean protein</span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs text-[var(--journal-accent)] font-medium">3:00 PM</span>
                        <span className="text-xs text-gray-300">Afternoon Snack - Prevent energy crash</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className="text-xs text-[var(--journal-accent)] font-medium">7:00 PM</span>
                        <span className="text-xs text-gray-300">Dinner - Light meal, avoid heavy carbs</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className="text-xs text-gray-400 font-medium">8:00 PM</span>
                        <span className="text-xs text-gray-300">Hydration - Drink water, avoid late eating</span>
                      </div>
                    </div>
                  </div>
                </div>


                </details>
              </div>
            ) : (
              <div className="journal-empty">
                <p>No meal plan yet. Build one to log its meals here.</p>
                <a className="journal-secondary" href="#meal-planner">Open meal planner</a>
              </div>
            )}
          </section>
          <section className="journal-panel" aria-labelledby="intake-title">
            <div className="journal-section-heading"><h2 id="intake-title">Daily intake</h2></div>
            {dailyIntake ? (
              <dl className="intake-ledger">
                {[
                  ['Calories', 'calories', 'kcal'], ['Protein', 'protein', 'g', 4],
                  ['Carbohydrates', 'carbohydrates', 'g', 4], ['Fats', 'fats', 'g', 9],
                ].map(([label, key, unit, energy]) => {
                  const amount = dailyIntake.totalNutrients?.[key];
                  const share = aiMealPlan?.macroSplit?.[key];
                  const target = aiMealPlan?.targetCalories && (key === 'calories' || share != null)
                    ? key === 'calories' ? aiMealPlan.targetCalories : aiMealPlan.targetCalories * share / 100 / energy
                    : dailyIntake.targetNutrients?.[key];
                  return (
                    <div key={key} className="intake-line">
                      <dt>{label}</dt>
                      <dd><strong>{Number.isFinite(amount) ? Math.round(amount) : '—'}</strong>{Number.isFinite(target) && <> / {Math.round(target)}</>} {unit}</dd>
                      {target > 0 && Number.isFinite(amount) && <progress aria-label={`${label} toward daily target`} max={target} value={Math.max(0, Math.min(amount, target))} />}
                    </div>
                  );
                })}
              </dl>
            ) : intakeFailed ? <p role="alert" className="journal-muted">Daily intake is unavailable. Reload to try again.</p>
              : <p role="status" className="journal-muted">Loading daily intake…</p>}
          </section>
        </div>

          {/* Food Photo Analysis Section */}
          <section id="food-photo" tabIndex={-1} className="journal-panel" aria-labelledby="food-photo-title">
            <div className="journal-section-heading">
              <div><h2 id="food-photo-title">Log from a photo</h2><p className="journal-muted">Review the estimate before adding it to your intake.</p></div>
            </div>
            <div className="photo-layout">
              <div className="photo-controls">
                  {uploadedImage ? <img src={uploadedImage} alt="Your food photo" className="photo-preview" /> :
                    <div className="photo-placeholder"><FiCamera aria-hidden="true" /> No photo selected</div>}
                  <label className="journal-secondary photo-picker">
                    Choose Food Photo
                    <input type="file" accept="image/*" onChange={handleImageUpload} disabled={isAnalyzing || isLogging} className="sr-only" />
                  </label>
                  <button 
                    onClick={analyzeFood}
                    disabled={isAnalyzing || isLogging || !uploadedImage}
                    className="journal-action"
                  >
                    {isAnalyzing ? (
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-5 h-5">
                          <div className="w-full h-full border-2 border-black border-t-transparent rounded-full animate-spin"></div>
                        </div>
                        <span>Analyzing...</span>
                      </div>
                    ) : (
                      'Analyze Food'
                    )}
                  </button>
                </div>
                {/* Nutrition Facts */}
                <div className="photo-results">
                  <h3 className="text-lg font-semibold mb-3">Estimated Nutrition Facts</h3>
                  
                  {/* Error Message Display */}
                  {analysisError && (
                    <div role="alert" className="w-full mb-4 p-4 bg-red-900/20 border border-red-500/30 rounded-lg">
                      <div className="flex items-center justify-center md:justify-start">
                        <i className="fas fa-exclamation-triangle text-red-400 mr-3"></i>
                        <p className="text-red-300 text-sm">{analysisError}</p>
                      </div>
                    </div>
                  )}
                  
                  {foodAnalysis ? <div className="photo-facts">
                    <div className="photo-fact">
                      <p className="mb-2 text-xs text-center text-gray-400">Protein</p>
                      <p className="text-2xl font-bold text-center">{foodAnalysis ? `${foodAnalysis.nutrients.protein} g` : 'N/A'}</p>
                    </div>
                    <div className="photo-fact">
                      <p className="mb-2 text-xs text-center text-gray-400">Calories</p>
                      <p className="text-2xl font-bold text-center">{foodAnalysis ? `${foodAnalysis.nutrients.calories} kcal` : 'N/A'}</p>
                    </div>
                    <div className="photo-fact">
                      <p className="mb-2 text-xs text-center text-gray-400">Sugar</p>
                      <p className="text-2xl font-bold text-center">{foodAnalysis ? `${foodAnalysis.nutrients.sugar} g` : 'N/A'}</p>
                    </div>
                    <div className="photo-fact">
                      <p className="mb-2 text-xs text-center text-gray-400">Carbohydrates</p>
                      <p className="text-2xl font-bold text-center">{foodAnalysis ? `${foodAnalysis.nutrients.carbohydrates} g` : 'N/A'}</p>
                    </div>
                  </div> : <p className="journal-muted">Analyze a photo to see calories and nutrients here.</p>}

                  {Number.isFinite(foodAnalysis?.nutrients?.calories) && (
                    <button
                      type="button"
                      disabled={isLogging || isAnalyzing}
                      onClick={() => logFood('photo', foodAnalysis.foodName, foodAnalysis.nutrients, 'snack')}
                      className="journal-action mt-4"
                    >
                      Add to Daily Intake
                    </button>
                  )}
                  {renderLogStatus('photo')}
                </div>
            </div>
          </section>



          <section id="meal-planner" tabIndex={-1} className="journal-panel" aria-labelledby="meal-planner-title">
            <div className="journal-section-heading">
              <div><h2 id="meal-planner-title">Build a meal plan</h2><p className="journal-muted">Choose your goals, preferences, and number of days.</p></div>
              <button type="button" className="journal-secondary" onClick={handleShowHistory}>Plan history</button>
            </div>
                <div className="space-y-8">
                  {/* Category: Goal */}
                  <div>
                    <label className="block text-base font-semibold text-[var(--journal-accent)] mb-3">Goal-Based Nutrition</label>
                    <div className="flex flex-row flex-wrap w-full gap-2">
                      {goalOptions.map((goal) => (
                        <button
                          key={goal}
                          type="button"
                          onClick={() => toggleTag('goal', goal)}
                          aria-pressed={selectedTags.goal.includes(goal)}
                          className={`px-4 py-2 rounded-md border border-gray-600 hover:border-[var(--journal-accent)] transition-colors ${selectedTags.goal.includes(goal) ? 'bg-[var(--journal-accent)] text-black' : 'bg-[var(--journal-panel)] text-white'}`}
                        >
                          {goal}
                        </button>
                      ))}
                    </div>
                  </div>
                  <hr className="my-2 border-gray-700" />
                  {/* Category: Condition */}
                  <div>
                    <label className="block text-base font-semibold text-[var(--journal-accent)] mb-3">Health Conditions</label>
                    <div className="flex flex-row flex-wrap w-full gap-2">
                      {conditionOptions.map((condition) => (
                        <button
                          key={condition}
                          type="button"
                          onClick={() => toggleTag('condition', condition)}
                          aria-pressed={selectedTags.condition.includes(condition)}
                          className={`px-4 py-2 rounded-md border border-gray-600 hover:border-[var(--journal-accent)] transition-colors ${selectedTags.condition.includes(condition) ? 'bg-[var(--journal-accent)] text-black' : 'bg-[var(--journal-panel)] text-white'}`}
                        >
                          {condition}
                        </button>
                      ))}
                    </div>
                  </div>
                  <hr className="my-2 border-gray-700" />
                  {/* Category: Lifestyle */}
                  <div>
                    <label className="block text-base font-semibold text-[var(--journal-accent)] mb-3">Lifestyle Preferences</label>
                    <div className="flex flex-row flex-wrap w-full gap-2">
                      {lifestyleOptions.map((lifestyle) => (
                        <button
                          key={lifestyle}
                          type="button"
                          onClick={() => toggleTag('lifestyle', lifestyle)}
                          aria-pressed={selectedTags.lifestyle.includes(lifestyle)}
                          className={`px-4 py-2 rounded-md border border-gray-600 hover:border-[var(--journal-accent)] transition-colors ${selectedTags.lifestyle.includes(lifestyle) ? 'bg-[var(--journal-accent)] text-black' : 'bg-[var(--journal-panel)] text-white'}`}
                        >
                          {lifestyle}
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* Plan Duration */}
                  <div className="mt-6">
                    <label className="block mb-3 text-base font-semibold text-white">Select Plan Duration</label>
                    <div className="flex flex-wrap gap-2">
                      {[1, 2, 3, 4, 5, 6, 7].map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => setSelectedDays(days)}
                          aria-pressed={selectedDays === days}
                          className={`px-4 py-2 rounded-md border ${selectedDays === days ? 'bg-[var(--journal-accent)] text-black border-[var(--journal-accent)]' : 'bg-[var(--journal-panel)] text-white border-gray-600 hover:border-[var(--journal-accent)]'} transition-colors`}
                        >
                          {days} Day{days > 1 ? 's' : ''}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                {/* Combined Tags and Input Box with Action Box */}
                <div className="planner-actions">
                  <div className="planner-notes">
                    <div className="flex items-center gap-2 flex-wrap">
                      {allTags.map((tag, index) => (
                        <div key={index} className="bg-[var(--journal-accent)] text-black rounded px-2 py-1 text-sm font-medium flex items-center gap-1 mr-1">
                          {tag}
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              removeTag(Object.keys(selectedTags).find(key => selectedTags[key].includes(tag)), tag);
                            }}
                            className="text-black hover:text-gray-700 text-xs ml-1"
                            title="Remove tag"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      <input 
                        type="text" 
                        aria-label="Preferences or notes"
                        value={customInput}
                        onChange={(e) => setCustomInput(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && addCustomTag()}
                        placeholder="Type your preferences or notes..." 
                        className="flex-1 min-w-[9rem] rounded-md px-2 py-2 border"
                      />
                      <button 
                        type="button" 
                        onClick={() => setCustomInput(prev => prev.slice(0, -1))}
                        className="px-3 py-1 text-white bg-gray-800 rounded-full hover:bg-gray-700" 
                        title="Backspace"
                      >
                        <i className="fas fa-backspace"></i>
                      </button>
                    </div>
                    <div className="mt-1 text-xs text-gray-400">Selected tags appear inside the box. You can also write your own preferences, restrictions, or notes here.</div>
                  </div>
                  <div className="journal-tools">
                    <button 
                      type="button" 
                      onClick={clearAllTags}
                      className="journal-secondary"
                      title="Clear"
                    >
                      Clear
                    </button>
                    <button 
                      type="button" 
                      onClick={generateNutritionPlan}
                      disabled={isGenerating}
                      className="journal-action"
                    >
                      {isGenerating ? 'Generating…' : 'Generate Plan'}
                    </button>
                  </div>
                </div>
            {generationFailed && <p role="alert" className="auth-error">Could not generate a plan. Please try again.</p>}
          </section>
          <details className="journal-panel journal-extras">
            <summary>Nutrition resources</summary>
            <NutritionCarousel items={carouselItems} />
          </details>
      </JournalLayout>

      {showResultsModal && dietPlan && (
        <JournalDialog wide title={`Your ${dietPlan.summary.totalDays}-day meal plan`} onClose={() => setShowResultsModal(false)}>
          <dl className="plan-metrics">
            <div><dt>Daily calories</dt><dd>{dietPlan.summary.dailyCalories} kcal</dd></div>
            <div><dt>Protein target</dt><dd>{dietPlan.summary.macroBreakdown.protein} g</dd></div>
          </dl>
          <div className="plan-day-nav">
            <button type="button" className="journal-secondary" onClick={() => changeMealDay(-1)} disabled={currentDay === 1}>Previous Day</button>
            <h3 aria-live="polite">Day {currentDay} of {dietPlan.summary.totalDays}</h3>
            <button type="button" className="journal-secondary" onClick={() => changeMealDay(1)} disabled={currentDay === dietPlan.summary.totalDays}>Next Day</button>
          </div>
          {todaysPlan ? (
            <ul className="plan-meals">
              {[
                ['breakfast', 'Breakfast'], ['snack1', 'Morning snack'], ['lunch', 'Lunch'],
                ['snack2', 'Evening snack'], ['dinner', 'Dinner'],
              ].map(([key, label]) => {
                const meal = todaysPlan[key];
                if (!meal?.name) return null;
                return <li key={key}>
                  <p className="meal-kind">{label}</p>
                  <h4>{meal.name}</h4>
                  {meal.calories != null && <p className="journal-muted">{meal.calories} calories</p>}
                  {meal.ingredients?.length > 0 && <p className="journal-muted">{meal.ingredients.join(', ')}</p>}
                  {meal.instructions && <p>{meal.instructions}</p>}
                </li>;
              })}
            </ul>
          ) : <p className="journal-empty">This plan has no saved meals for day {currentDay}.</p>}
          <details className="meal-details">
            <summary>Shopping staples</summary>
            <dl className="plan-meals">
              {Object.entries(dietPlan.shoppingList).map(([category, items]) => (
                <div key={category}><dt className="meal-kind">{category}</dt><dd>{items.join(', ')}</dd></div>
              ))}
            </dl>
          </details>
        </JournalDialog>
      )}
      {showHistoryModal && (
        <JournalDialog title="Plan history" onClose={() => setShowHistoryModal(false)}>
          {loadingHistory ? <p role="status" className="journal-muted">Loading plans…</p>
            : historyFailed ? <div className="journal-empty"><p role="alert">Could not load plan history.</p>
              <button type="button" className="journal-secondary" onClick={fetchPlanHistory}>Retry</button></div>
            : planHistory.length ? (
              <ul className="plan-meals">
                {planHistory.map((plan, index) => <li key={plan._id || index}>
                  <h3>{plan.title || `Nutrition plan ${planHistory.length - index}`}</h3>
                  {plan.createdAt && <p className="journal-muted">{new Date(plan.createdAt).toLocaleDateString()}</p>}
                  <p className="journal-muted">{plan.goal?.replace(/[-_]/g, ' ') || 'Custom'}
                    {plan.targetCalories != null && ` · ${plan.targetCalories} kcal`}
                    {plan.macroSplit?.protein != null && plan.targetCalories != null && ` · ${Math.round(plan.macroSplit.protein * plan.targetCalories / 400)} g protein`}
                  </p>
                </li>)}
              </ul>
            ) : <p className="journal-empty">No plans yet. Generated nutrition plans will appear here.</p>}
        </JournalDialog>
      )}
    </div>
  );
};

export default Nutrition;