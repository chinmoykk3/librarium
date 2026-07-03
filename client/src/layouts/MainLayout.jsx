import Sidebar from "../components/layout/Sidebar";
import Navbar from "../components/layout/Navbar";

function MainLayout({ children }) {
  return (
    <div className="min-h-screen bg-[#09090B] text-white">
      {/* Sidebar */}
      <Sidebar />

      {/* Main Content */}
      <div className="ml-72">
        {/* Navbar */}
        <header className="fixed top-0 left-72 right-0 h-20 z-40">
          <Navbar />
        </header>

        {/* Page Content */}
        <main className="pt-24 px-8 pb-8">{children}</main>
      </div>
    </div>
  );
}

export default MainLayout;
