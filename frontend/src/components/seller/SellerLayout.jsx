
import { Suspense, useState } from "react";
import { Outlet } from "react-router-dom";
import SellerSidebar from "./SellerSidebar";
import SellerNavbar from "./SellerNavbar";
import { SellerLoading } from "./SellerState";
import "../../styles/seller/seller-layout.css";

const SellerLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="seller-layout">
      <SellerSidebar
        isOpen={sidebarOpen}
        closeSidebar={() => setSidebarOpen(false)}
      />

      <div className="seller-main">
        <SellerNavbar
          toggleSidebar={() => setSidebarOpen(!sidebarOpen)}
        />

        <main className="seller-content">
          <Suspense fallback={<SellerLoading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
};

export default SellerLayout;
