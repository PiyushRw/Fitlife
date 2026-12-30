import { Link } from 'react-router-dom';
import { FiActivity } from 'react-icons/fi';

export default function JournalBrand() {
  return <Link className="journal-brand" to="/" aria-label="FitLife home">
    <span className="journal-mark"><FiActivity aria-hidden="true" /></span><strong>FitLife</strong>
  </Link>;
}