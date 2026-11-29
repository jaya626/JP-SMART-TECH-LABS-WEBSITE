
import { useState } from "react";

import STLUploader from "./STLUploader";
import ModelViewer from "./ModelViewer";

import {
  usePrintSettings,
  PrintOptionsPanel,
  PriceSummaryPanel,
} from "./PrintSettings";

import "./Customization.css";
import "./PrintSettings.css";

function CustomizationSection() {
  const [uploadedFile, setUploadedFile] = useState(null);
  const [modelInfo, setModelInfo] = useState(null);
  const [selectedColor, setSelectedColor] = useState("red");
  const [showPrice, setShowPrice] = useState(false);

  const {
    settings,
    quote,
    hasModel,
    updateSetting,
    handleAddToCart,
  } = usePrintSettings({
    volume: modelInfo?.volume || 0,
    selectedColor,
  });

  const handleFileAccepted = (fileData) => {
    setUploadedFile(fileData);
    setModelInfo(null);
    setShowPrice(false);
  };

  const handleCart = () => {
    handleAddToCart();
  };

  return (
    <section className="customization-section" id="customization">
      <div className="customization-container">

        {/* PAGE TITLE */}
        <header className="customization-title-panel">
          <span className="customization-eyebrow">
            DESIGN YOUR OWN
          </span>

          <h2>
            Customization <span>Studio</span>
          </h2>

          <p>
            Upload your design, configure your print and preview it in 3D.
          </p>
        </header>

        {/* MAIN WORKSPACE */}
        <div className="customization-workspace">

          {/* LEFT SIDE */}
          <div className="customization-left-column">

            {/* UPLOAD */}
            <section className="customization-upload-panel">
              <div className="customization-panel-heading">
                <span className="customization-step">01</span>
                <div>
                  <h3>Upload Your Model</h3>
                  <p>Upload your STL design file.</p>
                </div>
              </div>

              <STLUploader onFileAccepted={handleFileAccepted} />
            </section>

            {/* PRINT OPTIONS */}
            <section className="customization-options-panel">
              <PrintOptionsPanel
                settings={settings}
                updateSetting={updateSetting}
                selectedColor={selectedColor}
                onColorChange={setSelectedColor}
                hasModel={hasModel}
                estimatedWeight={quote.weight}
                onViewPrice={() => setShowPrice(true)}
                onAddToCart={handleCart}
              />
            </section>

          </div>

          {/* RIGHT SIDE - SIMULATION */}
          <section className="customization-viewer-panel">
            <div className="customization-simulation-heading">
              <span className="customization-step">02</span>
              <div>
                <h3>3D Simulation</h3>
                <p>Preview and inspect your model.</p>
              </div>
            </div>

            <ModelViewer
              file={uploadedFile}
              color={selectedColor}
              onModelInfo={setModelInfo}
            />
          </section>

        </div>
      </div>

      {/* PRICE SUMMARY MODAL */}
      {showPrice && (
        <div
          className="price-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowPrice(false);
            }
          }}
        >
          <div
            className="price-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="price-modal-title"
          >
            <div className="price-modal-header">
              <div>
                <span className="print-price-eyebrow">
                  YOUR CONFIGURATION
                </span>
                <h3 id="price-modal-title">Price Summary</h3>
              </div>

              <button
                type="button"
                className="price-modal-close"
                onClick={() => setShowPrice(false)}
                aria-label="Close price summary"
              >
                ×
              </button>
            </div>

            <PriceSummaryPanel
              hasModel={hasModel}
              quote={quote}
              settings={settings}
            />

            <div className="price-modal-actions">
              <button
                type="button"
                className="price-modal-secondary"
                onClick={() => setShowPrice(false)}
              >
                Continue Editing
              </button>

              <button
                type="button"
                className="price-modal-cart"
                disabled={!hasModel}
                onClick={handleCart}
              >
                Add to Cart
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default CustomizationSection;
