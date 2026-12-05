import { Link, NavLink } from 'react-router-dom';
import { FiCalendar, FiActivity, FiClipboard } from 'react-icons/fi';
import { useAuth } from '../contexts/AuthContext';
import { getAvatarInitials } from '../utils/avatarUtils';

export default function Sidebar({ profilePhoto = null, userName = 'User' }) {
  const { user } = useAuth();
  const photo = profilePhoto || user?.profilePicture;
  const name = userName !== 'User' ? userName : (user?.firstName || user?.fullName || user?.name || 'User');

  return (
    <aside className="journal-rail profile-rail">
      <Link to="/preference" className="profile-rail-account" aria-label={`Preferences for ${name}`}>
        {photo ? <img src={photo} alt="" /> : <span aria-hidden="true">{getAvatarInitials(name)}</span>}
        <strong>{name}</strong>
      </Link>
      <nav aria-label="Training journal">
        <NavLink to="/profile"><FiCalendar aria-hidden="true" /> Schedule</NavLink>
        <NavLink to="/workout"><FiActivity aria-hidden="true" /> Workouts</NavLink>
        <NavLink to="/nutrition"><FiClipboard aria-hidden="true" /> Nutrition</NavLink>
      </nav>
    </aside>
  );
}
