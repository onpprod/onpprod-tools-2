import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import BackgroundCanvas from './components/BackgroundCanvas';
import { useAppStore } from './store/useAppStore';
import Home from './pages/Home';
import Features from './pages/Features';
import Login from './pages/Login';
import Register from './pages/Register';
import Kanban from './pages/Kanban';
import PokerLobby from './pages/PokerLobby';
import PokerRoom from './pages/PokerRoom';
import './App.css';

function App() {
  const refreshAuth = useAppStore((state) => state.refreshAuth);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  return (
    <Router>
      {/* Dynamic particles background */}
      <BackgroundCanvas />
      
      {/* Top navigation */}
      <Navbar />
      
      {/* Main content body */}
      <main className="flex-1 w-full">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/features" element={<Features />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/kanban" element={<Kanban />} />
          <Route path="/poker" element={<PokerLobby />} />
          <Route path="/poker/room/:code" element={<PokerRoom />} />
        </Routes>
      </main>
      
      {/* Bottom footer */}
      <Footer />
    </Router>
  );
}

export default App;
