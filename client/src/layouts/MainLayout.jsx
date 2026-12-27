import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar.jsx';
import Footer from '../components/Footer.jsx';

function MainLayout() {
  return (
    <div className="relative flex min-h-screen flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <div aria-hidden="true" className="outfield-stripes pointer-events-none fixed inset-0 -z-10" />
      <Navbar />
      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-12 lg:px-10"
      >
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

export default MainLayout;
