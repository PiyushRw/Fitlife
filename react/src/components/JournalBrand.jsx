import { Link } from 'react-router-dom';
import { FiBookOpen } from 'react-icons/fi';

export default function JournalBrand() {
  return <Link className="journal-brand" to="/" aria-label="FitLife home">
    <span className="journal-mark"><FiBookOpen aria-hidden="true" /></span><strong>FitLife</strong>
  </Link>;
}
