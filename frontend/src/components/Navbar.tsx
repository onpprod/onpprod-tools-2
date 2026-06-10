import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';

const Navbar: React.FC = () => {
  const [menuActive, setMenuActive] = useState(false);
  const { isAuthenticated, logout, user } = useAppStore();
  const navigate = useNavigate();

  const handleLogout = async (e: React.MouseEvent) => {
    e.preventDefault();
    await logout();
    navigate('/');
    setMenuActive(false);
  };

  return (
    <>
      <nav>
        <Link className="logo" to="/">
          ONPPROD
        </Link>
        
        <div className="nav-links">
          <Link to="/">Home</Link>
          <Link to="/features">Features</Link>
          <Link to="/kanban">Kanban</Link>
          <Link to="/poker">Planning Poker</Link>
          {isAuthenticated ? (
            <>
              <span className="nav-user-label">
                Hi, {user?.username}
              </span>
              <a 
                href="#logout" 
                onClick={handleLogout}
              >
                Logout
              </a>
            </>
          ) : (
            <Link to="/login">Login</Link>
          )}
        </div>

        <button 
          className={`hamburger ${menuActive ? 'active' : ''}`}
          onClick={() => setMenuActive(!menuActive)}
          aria-label="Menu"
        >
          <span></span>
          <span></span>
          <span></span>
        </button>
      </nav>

      <div className={`mobile-nav ${menuActive ? 'active' : ''}`}>
        <Link to="/" onClick={() => setMenuActive(false)}>Home</Link>
        <Link to="/features" onClick={() => setMenuActive(false)}>Features</Link>
        <Link to="/kanban" onClick={() => setMenuActive(false)}>Kanban</Link>
        <Link to="/poker" onClick={() => setMenuActive(false)}>Planning Poker</Link>
        {isAuthenticated ? (
          <>
            <span className="nav-user-label">
              Hi, {user?.username}
            </span>
            <a 
              href="#logout" 
              onClick={handleLogout}
            >
              Logout
            </a>
          </>
        ) : (
          <Link to="/login" onClick={() => setMenuActive(false)}>Login</Link>
        )}
      </div>
    </>
  );
};

export default Navbar;
