import { FiPlus } from 'react-icons/fi';
import salmon from '../assets/images/salmon-greens.webp';
import './NutritionResources.css';

const foods = [
  ['Salmon', 'Omega-3 · Protein · Vitamins D & B12', 'Flake cooked salmon over warm quinoa and spinach. Finish with lemon juice and cracked pepper.'],
  ['Spinach', 'Iron · Folate · Vitamins C & K', 'Stir a handful into dal just before serving. A squeeze of lime helps your body absorb the iron in the leaves.'],
  ['Greek Yogurt', 'Protein · Calcium · Vitamin B12', 'Mix plain Greek yogurt with grated cucumber, mint and roasted cumin for a quick raita. Look for live cultures on the label.'],
  ['Sweet Potatoes', 'Beta-carotene · Fiber · Potassium · Vitamin C', 'Roast wedges with cumin and paprika. Serve with chickpeas and a spoonful of plain yogurt.'],
  ['Blueberries', 'Fiber · Vitamins C & K · Antioxidants', 'Fold fresh or frozen berries into warm oats and top with chopped almonds for crunch.'],
  ['Quinoa', 'Protein · Iron · Fiber · Magnesium', 'Rinse before cooking, then toss with chopped cucumber, tomatoes and lemon for a grain salad.'],
];

export default function NutritionResources() {
  return <section className="food-guide" aria-labelledby="food-guide-title">
    <header>
      <h2 id="food-guide-title">Nutrition resources</h2>
      <p>Choose an ingredient for a meal idea.</p>
    </header>
    <div className="food-guide-layout">
      <figure>
        <img src={salmon} loading="lazy" width="800" height="600" alt="Salmon served over greens with a fresh salsa" />
        <figcaption><span>On the plate</span>Salmon &amp; greens</figcaption>
      </figure>
      <div className="food-index">
        {foods.map(([name, nutrients, idea]) => <details key={name} name="nutrition-ingredient">
          <summary><strong>{name}</strong><span>{nutrients}</span><FiPlus aria-hidden="true" /></summary>
          <p>{idea}</p>
        </details>)}
      </div>
    </div>
  </section>;
}
