import guides from '../wellness/guides.json';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';

const FaqPage = () => {
  const [openIndex, setOpenIndex] = useState(null);

  const faqs = guides.filter(item => item.path === '/faq').map(item=>({question:item.title,answer:item.text}));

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