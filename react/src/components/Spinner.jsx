import React from 'react';
import './Spinner.css';

const Spinner = () => (
  <div className="spinner-container" role="status">
    <div className="spinner"></div>
    <span>Loading...</span>
  </div>
);

export default Spinner; 