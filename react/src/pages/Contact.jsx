import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import ApiService from '../utils/api';

const Contact = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: ''
  });

  const [submitted, setSubmitted] = useState(false);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const data = await ApiService.makeRequest('/api/v1/contact', {
        method: 'POST',
        body: formData,
      });
      if (data && data.success) {
        setSubmitted(true);
        setTimeout(() => setSubmitted(false), 3000);
        setFormData({ name: '', email: '', subject: '', message: '' });
      } else {
        alert(data?.error || 'Failed to send message');
      }
    } catch (err) {
      alert('Error: ' + (err.message || 'Failed to send message'));
    }
  };

  return (
    <main id="contact-page" className="journal-wrap journal-page journal-reading">
      <div className="journal-panel">
        <header className="journal-page-title">
          <h1>Get In Touch</h1>
          <p className="text-[13px] sm:text-sm text-[var(--journal-muted)] max-w-[480px] mx-auto leading-tight">
            We would love to hear from you! Whether you have a question, feedback, or just want to say hello, feel free to reach us. Our team is here to assist you with anything you need.
          </p>
        </header>

        <section className="max-w-4xl mx-auto flex flex-col sm:flex-row bg-[var(--journal-raised)] rounded-xl shadow-md overflow-hidden">
          {/* Contact Info */}
          <div className="sm:w-1/3 bg-[var(--journal-raised)] p-4 sm:p-6 rounded-md">
            <div>
              <h2 className="text-[15px] font-semibold mb-2">Contact Information</h2>
              <p className="text-sm leading-tight mb-8 opacity-90">
                If you have any questions, please feel free to contact us.
              </p>
              <ul className="space-y-4 text-sm opacity-90">
                <li className="flex items-center space-x-3">
                  <i className="fas fa-phone-alt text-[12px]"></i>
                  <div>
                    <div>+8801779717686</div>
                    <div>+988678363866</div>
                  </div>
                </li>
                <li className="flex items-center space-x-3">
                  <i className="fas fa-envelope text-[12px]"></i>
                  <div>Support@fitlife.com</div>
                </li>
                <li className="flex items-center space-x-3">
                  <i className="fas fa-map-marker-alt text-[12px]"></i>
                  <div>New York, USA</div>
                </li>
              </ul>
            </div>
          </div>

          {/* Contact Form */}
          <form className="contact-form min-w-0 sm:w-2/3 p-4 sm:p-6 space-y-6 bg-[var(--journal-panel)] rounded-b-xl sm:rounded-r-xl sm:rounded-bl-none" onSubmit={handleSubmit}>

            <div className="flex flex-col sm:flex-row sm:space-x-6 space-y-6 sm:space-y-0">
              <div className="flex-1">
                <label className="block text-sm font-semibold text-[var(--journal-muted)] mb-1" htmlFor="name">Your Name</label>
                <input 
                  className="w-full fitlife-input"
                  id="name" 
                  name="name" 
                  type="text" 
                  value={formData.name}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <div className="flex-1">
                <label className="block text-sm font-semibold text-[var(--journal-muted)] mb-1" htmlFor="email">Your Email</label>
                <input 
                  className="w-full fitlife-input"
                  id="email" 
                  name="email" 
                  type="email" 
                  value={formData.email}
                  onChange={handleInputChange}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[var(--journal-muted)] mb-1" htmlFor="subject">Your Subject</label>
              <input 
                className="w-full"
                id="subject" 
                name="subject" 
                type="text" 
                value={formData.subject}
                onChange={handleInputChange}
                required
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[var(--journal-accent)] mb-1" htmlFor="message">Message</label>
              <textarea 
                className="w-full resize-none fitlife-input"
                id="message" 
                name="message" 
                rows="3" 
                placeholder="Write here your message"
                value={formData.message}
                onChange={handleInputChange}
                required
              ></textarea>
            </div>

            <button className="journal-action" type="submit">
              <i className="fas fa-paper-plane"></i>
              Send Message
            </button>
            {submitted && (
              <div className="journal-notice" role="status">
                Thank you for contacting us! We'll get back to you soon.
              </div>
            )}
          </form>
        </section>
      </div>

      <footer className="max-w-7xl mx-auto w-full px-4 sm:px-8 lg:px-12 py-6 flex flex-col sm:flex-row items-center justify-between text-sm text-[var(--journal-muted)] font-normal border-t border-[var(--journal-line)] mt-8">
        <Link to="/" className="flex items-center space-x-1 mb-4 sm:mb-0 group">
          <span className="text-[var(--journal-accent)] font-semibold text-lg leading-none group-hover:text-[var(--journal-accent)] transition-colors">Fit</span>
          <span className="text-white font-semibold text-lg leading-none group-hover:text-gray-300 transition-colors">Life</span>
        </Link>
        <nav className="flex space-x-6 mb-4 sm:mb-0">
          <Link to="/terms" className="hover:text-[var(--journal-accent)] transition-colors">Terms</Link>
          <Link to="/privacy" className="hover:text-[var(--journal-accent)] transition-colors">Privacy</Link>
          <Link to="/cookies" className="hover:text-[var(--journal-accent)] transition-colors">Cookies</Link>
        </nav>
        <div className="flex space-x-6 text-[var(--journal-accent)] text-[14px]">
          <a aria-label="LinkedIn" className="hover:text-[var(--journal-hover)] transition-colors" href="https://linkedin.com/company/fitlife" target="_blank" rel="noopener noreferrer">
            <i className="fab fa-linkedin-in"></i>
          </a>
          <a aria-label="Facebook" className="hover:text-[var(--journal-hover)] transition-colors" href="https://facebook.com/fitlife" target="_blank" rel="noopener noreferrer">
            <i className="fab fa-facebook-f"></i>
          </a>
          <a aria-label="Twitter" className="hover:text-[var(--journal-hover)] transition-colors" href="https://twitter.com/fitlife" target="_blank" rel="noopener noreferrer">
            <i className="fab fa-twitter"></i>
          </a>
          <a aria-label="Instagram" className="hover:text-[var(--journal-hover)] transition-colors" href="https://instagram.com/fitlife" target="_blank" rel="noopener noreferrer">
            <i className="fab fa-instagram"></i>
          </a>
        </div>
      </footer>
    </main>
  );
};

export default Contact;