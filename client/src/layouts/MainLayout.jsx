import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar.jsx';
import Footer from '../components/Footer.jsx';
import { useHealthCheck } from '../hooks/useHealthCheck.js';

function MainLayout() {
  const health = useHealthCheck();

  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="pitch-grid pointer-events-none fixed inset-0 -z-10 opacity-45" />
      <Navbar status={health.status} onRecheck={health.recheck} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <Outlet context={{ health }} />
      </main>
      <Footer />
    </div>
  );
}

export default MainLayout;
