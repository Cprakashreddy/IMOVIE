import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/Navbar';
import { CitySelectorModal } from '../components/CitySelectorModal';
import { AiAssistantWidget } from '../components/AiAssistantWidget';

export const MainLayout = () => {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar />
      <CitySelectorModal />
      <main style={{ flex: 1 }}>
        <Outlet />
      </main>
      <AiAssistantWidget />
      <footer className="footer">
        <div
          className="container"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>© {new Date().getFullYear()} IMovies — AI-Powered Multi-City Movie Ticket Booking System</span>
          <span>Smart Cinema Discovery & Instant Digital Ticketing</span>
        </div>
      </footer>
    </div>
  );
};
