
import { lazy, Suspense, useState } from "react";

import STLUploader from "./STLUploader";

// The 3D viewer (three.js) downloads only after a model is uploaded.
const ModelViewer = lazy(() => import("./ModelViewer"));

function ViewerPlaceholder({ loading = false }) {
  return (
    <div className="model-viewer-container">
      <div className="model-viewer-layout">
        <div className="model-viewer-viewport">
          {loading ? (
            <div className="model-viewer-overlay">
              <div className="model-viewer-loader" />
              <h3>Loading 3D viewer</h3>
            </div>
          ) : (
            <div className="model-viewer-empty">
              <div className="model-viewer-empty-icon">◇</div>
              <h3>Your 3D model will appear here</h3>
              <p>Upload an STL file to preview and inspect your design.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
import QuoteRequestForm from "../quote/QuoteRequestForm";

import {
  usePrintSettings,
  PrintOptionsPanel,
  PriceSummaryPanel,
} from "./PrintSettings";

import "./Customization.css";
import "./PrintSettings.css";

// headingLevel 1 when the section is the whole page (/customize),
// 2 when it sits inside the home page. fitScreen makes the studio fill the
// window below the header, with the settings column scrolling on its own.
function CustomizationSection({ headingLevel = 2, fitScreen = false }) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const [uploadedFile, setUploadedFile] = useState(null);
  const [modelInfo, setModelInfo] = useState(null);
  const [selectedColor, setSelectedColor] = useState("red");
  const [showPrice, setShowPrice] = useState(false);
  const [showQuoteForm, setShowQuoteForm] = useState(false);

  const {
    settings,
    quote,
    hasModel,
    updateSetting,
  } = usePrintSettings({
    volume: modelInfo?.volume || 0,
    selectedColor,
  });

  const handleFileAccepted = (fileData) => {
    setUploadedFile(fileData);
    setModelInfo(null);
    setShowPrice(false);
  };

  // Custom prints are priced by our team, so the configured model is sent
  // as a quote request to the seller's Custom Studio (not the cart).
  const handleCart = () => {
    if (!hasModel) return;
    setShowPrice(false);
    setShowQuoteForm(true);
  };

  const modelName = uploadedFile?.name?.replace(/\.stl$/i, "") || "";

  return (
    <section
      className={`customization-section${fitScreen ? " customization-section--fit" : ""}`}
      id="customization"
    >
      <div className="customization-container">

        {/* PAGE TITLE */}
        <header className="customization-title-panel">
          <Heading>Price your print</Heading>

          <p>
            Drop in an STL file, turn it around in 3D, choose material and settings,
            and see what it costs before you send it to us.
          </p>
        </header>

        {/* MAIN WORKSPACE */}
        <div className="customization-workspace">

          {/* LEFT SIDE */}
          <div className="customization-left-column">

            {/* UPLOAD */}
            <section className="customization-upload-panel">
              <div className="customization-panel-heading">
                <div>
                  <h3>Upload your model</h3>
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
              <div>
                <h3>3D preview</h3>
                <p>Preview and inspect your model.</p>
              </div>
            </div>

            {uploadedFile ? (
              <Suspense fallback={<ViewerPlaceholder loading />}>
                <ModelViewer
                  file={uploadedFile}
                  color={selectedColor}
                  onModelInfo={setModelInfo}
                />
              </Suspense>
            ) : (
              <ViewerPlaceholder />
            )}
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
                  Your configuration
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
                Request a Quote
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUOTE REQUEST MODAL */}
      {showQuoteForm && (
        <div
          className="quote-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowQuoteForm(false);
          }}
        >
          <div className="quote-modal" role="dialog" aria-modal="true" aria-labelledby="quote-modal-title">
            <h2 id="quote-modal-title">Request a quote</h2>
            <p>
              We'll check your model and send you an exact price. The estimate
              shown here is a guide only.
            </p>

            <QuoteRequestForm
              attachedFile={uploadedFile?.file || null}
              allowFileUpload={false}
              defaults={{
                title: modelName ? `3D print: ${modelName}` : "",
                description: modelName
                  ? `Please print my model ${uploadedFile.name} with the settings below.`
                  : "",
                service: "3d-model-printing",
                material: settings.material,
                color: selectedColor,
                quantity: settings.quantity,
                infill: settings.infill,
                layerHeight: settings.layer,
                estimatePaise: Math.round((quote.total || 0) * 100),
              }}
              onCancel={() => setShowQuoteForm(false)}
            />
          </div>
        </div>
      )}
    </section>
  );
}

export default CustomizationSection;

