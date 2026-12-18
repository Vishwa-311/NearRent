import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { CircleUserRound, Menu } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import Avatar from '../ui/Avatar';
import NotificationBell from './NotificationBell';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const menuRef = useRef(null);

  // The account menu remembers the page it was opened on, so any navigation
  // closes it without an effect.
  const [openOn, setOpenOn] = useState(null);
  const menuOpen = openOn === location.key;

  // Close on Escape or a click outside the menu.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e) => e.key === 'Escape' && setOpenOn(null);
    const onClick = (e) => !menuRef.current?.contains(e.target) && setOpenOn(null);
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [menuOpen]);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  // Shown in the header on wide screens; on phones it moves into the menu.
  const listLink = (
    <NavLink to="/items/new" className="user-menu__phone-only">
      List an item
    </NavLink>
  );

  return (
    <header className="navbar">
      <div className="container navbar__inner">
        <Link to="/" className="navbar__brand">
          <svg
            className="navbar__logo"
            width="24"
            height="24"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
          >
            <rect width="32" height="32" rx="8" fill="currentColor" />
            <path
              d="M16 6.5c-4.142 0-7.5 3.358-7.5 7.5 0 5.39 6.21 10.67 7.12 11.42a.6.6 0 0 0 .76 0c.91-.75 7.12-6.03 7.12-11.42 0-4.142-3.358-7.5-7.5-7.5Z"
              fill="#ffffff"
            />
            <circle cx="16" cy="14" r="2.75" fill="currentColor" />
          </svg>
          <span>Near<strong>Rent</strong></span>
        </Link>

        <nav className="navbar__right" aria-label="Main">
          <NavLink to="/items/new" className="navbar__host">
            List an item
          </NavLink>
          {isAuthenticated && <NotificationBell />}

          <div className="user-menu" ref={menuRef}>
            <button
              type="button"
              className="user-menu__button"
              aria-expanded={menuOpen}
              aria-controls="account-menu"
              aria-label="Account menu"
              onClick={() => setOpenOn(menuOpen ? null : location.key)}
            >
              <Menu size={16} strokeWidth={2.25} aria-hidden="true" />
              {isAuthenticated ? (
                <Avatar user={user} />
              ) : (
                <CircleUserRound size={30} strokeWidth={1.25} aria-hidden="true" className="user-menu__guest" />
              )}
            </button>

            {menuOpen && (
              <div id="account-menu" className="user-menu__panel">
                {isAuthenticated ? (
                  <>
                    <p className="user-menu__who">
                      <strong>{user.name}</strong>
                      <span>{user.email}</span>
                    </p>
                    <NavLink to="/dashboard">Dashboard</NavLink>
                    <NavLink to="/bookings">Bookings</NavLink>
                    <NavLink to="/profile">Profile</NavLink>
                    <hr />
                    {listLink}
                    <NavLink to="/" end>
                      Browse items
                    </NavLink>
                    <hr />
                    <button type="button" onClick={handleLogout}>
                      Log out
                    </button>
                  </>
                ) : (
                  <>
                    <NavLink to="/login" className="user-menu__strong">
                      Log in
                    </NavLink>
                    <NavLink to="/register">Sign up</NavLink>
                    <hr />
                    {listLink}
                    <NavLink to="/" end>
                      Browse items
                    </NavLink>
                  </>
                )}
              </div>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
