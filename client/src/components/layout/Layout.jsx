import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import WakeUpNotice from './WakeUpNotice';

// Shared page frame. <Outlet /> is where the matched child route renders.
export default function Layout() {
  return (
    <div className="app">
      <Navbar />
      <WakeUpNotice />
      <main className="container main">
        <Outlet />
      </main>
      <footer className="footer">
        <div className="container footer__inner">
          <span><strong>NearRent</strong> · Hyperlocal Peer-to-Peer Rentals</span>
          <span>Pickup-only · Ambarnath, Maharashtra</span>
        </div>
      </footer>
    </div>
  );
}
