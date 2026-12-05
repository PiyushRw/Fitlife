import React, { useState } from 'react';
import { Link } from 'react-router-dom';

const FaqPage = () => {
  const [openIndex, setOpenIndex] = useState(null);

  const faqs = [
    {
      question: 'How does FitLife create personalized fitness plans?',
      answer: 'Our AI analyzes your fitness level, goals, and preferences to create a customized workout and nutrition plan. The more you use the app, the better it adapts to your needs.'
    },
    {
      question: 'Is there a free trial available?',
      answer: 'Yes, we offer a 14-day free trial for all new users. You can cancel anytime during the trial period without being charged.'
    },
    {
      question: 'What kind of equipment do I need?',
      answer: 'Our workouts can be done with minimal or no equipment. The app will adapt to the equipment you have available at home or in the gym.'
    },
    {
      question: 'How does the nutrition tracking work?',
      answer: 'You can log your meals by searching our food database or scanning barcodes. Our AI will track your macronutrients and provide insights to help you reach your goals.'
    },
    {
      question: 'Can I use FitLife if I have a medical condition?',
      answer: 'While our app provides general fitness guidance, we recommend consulting with a healthcare professional before starting any new exercise or diet program, especially if you have any medical conditions.'
    },
    {
      question: 'How do I cancel my subscription?',
      answer: 'You can cancel your subscription at any time through your account settings. Your access will continue until the end of your current billing period.'
    }
  ];

  const toggleFaq = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <main className="journal-wrap journal-page journal-reading">
      <div className="max-w-3xl mx-auto">
        <header className="journal-page-title"><h1>Frequently Asked Questions</h1></header>
        
        <div className="space-y-4">
          {faqs.map((faq, index) => (
            <div 
              key={index} 
              className="bg-[var(--journal-panel)] rounded-lg transition-all duration-300"
            >
              <button
                className={`w-full px-4 py-4 text-left gap-3 flex justify-between items-center ${openIndex === index ? 'bg-[var(--journal-raised)]' : ''}`}
                onClick={() => toggleFaq(index)}
                aria-expanded={openIndex === index}
              >
                <span className="font-medium text-lg">{faq.question}</span>
                <span className="text-[var(--journal-accent)] text-2xl">
                  {openIndex === index ? '−' : '+'}
                </span>
              </button>
              
              <div 
                className="px-4 pb-4" hidden={openIndex !== index}
              >
                <p className="text-[var(--journal-muted)]">{faq.answer}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-16 text-center">
          <h2 className="text-2xl font-semibold text-white mb-4">Still have questions?</h2>
          <p className="text-[var(--journal-muted)] mb-6">Our support team is here to help you with any questions.</p>
          <Link 
            to="/contact" 
            className="inline-block bg-[var(--journal-accent)] hover:bg-[var(--journal-hover)] text-black font-semibold px-6 py-3 rounded-full transition-colors"
          >
            Contact Support
          </Link>
        </div>

        <div className="mt-12 text-center">
          <Link 
            to="/" 
            className="inline-flex items-center text-[var(--journal-accent)] hover:text-[var(--journal-accent)] transition-colors"
          >
            ← Back to Home
          </Link>
        </div>
      </div>
    </main>
  );
};

export default FaqPage;
