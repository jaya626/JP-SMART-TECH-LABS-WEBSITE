import { useEffect } from "react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import CustomizationSection from "../components/customization/CustomizationSection";

import "../styles/home.css";

// Standalone page for the 3D model uploader and price estimator that also
// appears on the home page, so it can be linked to directly.
export default function CustomizationPage() {
  useEffect(() => {
    document.title = "Customize & Estimate | JP Smart Tech Labs";
  }, []);

  return (
    <>
      <Navbar />
      <main>
        <CustomizationSection headingLevel={1} fitScreen showGuide />
      </main>
      <Footer />
    </>
  );
}
