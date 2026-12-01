import { useState } from "react";
import { Link } from "react-router-dom";
import {
  UserRound,
  Mail,
  Phone,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Sparkles
} from "lucide-react";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import "../styles/create-account.css";

export default function CreateAccountPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  return (
    <>
      <Navbar />

      <main className="create-account-page">
        <section className="account-shell">

          <div className="account-showcase">
            <div className="showcase-content">
              <span className="showcase-tag">
                <Sparkles size={15} /> JP SMART TECH LABS
              </span>

              <h1>
                Bring your
                <span> ideas to life.</span>
              </h1>

              <p>
                Create your account and explore innovative 3D printing,
                custom products and prototyping solutions.
              </p>

              <div className="showcase-benefits">
                <div>
                  <ShieldCheck size={19} />
                  <span>Secure customer account</span>
                </div>
                <div>
                  <Sparkles size={19} />
                  <span>Personalised shopping experience</span>
                </div>
              </div>
            </div>

            <div className="showcase-decoration decoration-one" />
            <div className="showcase-decoration decoration-two" />

            <div className="showcase-footer">
              <span>DESIGN. CREATE. INNOVATE.</span>
              <span>© JP SMART TECH LABS</span>
            </div>
          </div>

          <div className="account-form-panel">
            <div className="account-form-container">
              <div className="account-heading">
                <span className="account-eyebrow">GET STARTED</span>
                <h2>Create your account</h2>
                <p>Enter your details to join our community.</p>
              </div>

              <button
                type="button"
                className="google-register-button"
                onClick={() => alert("Google sign-in will be enabled soon.")}
              >
                <svg viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/>
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.24 5.48-4.7 7.18l7.19 5.59c4.2-3.87 6.55-9.58 6.55-17.24Z"/>
                  <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.9.94 7.59 2.56 10.78l7.97-6.19Z"/>
                  <path fill="#34A853" d="M24 48c6.47 0 11.92-2.13 15.9-5.79l-7.19-5.59c-1.99 1.34-4.53 2.13-8.71 2.13-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/>
                </svg>
                Continue with Google
              </button>

              <div className="google-register-divider">
                <span>OR REGISTER WITH EMAIL</span>
              </div>

              <form
                className="account-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  alert("Frontend demo: account creation will be connected later.");
                }}
              >
                <div className="account-field">
                  <label>Full Name</label>
                  <div className="account-input-wrap">
                    <UserRound size={18} />
                    <input
                      type="text"
                      placeholder="Enter your full name"
                      required
                    />
                  </div>
                </div>

                <div className="account-field">
                  <label>Email Address</label>
                  <div className="account-input-wrap">
                    <Mail size={18} />
                    <input
                      type="email"
                      placeholder="you@example.com"
                      required
                    />
                  </div>
                </div>

                <div className="account-field">
                  <label>Phone Number</label>
                  <div className="account-input-wrap">
                    <Phone size={18} />
                    <input
                      type="tel"
                      placeholder="+91 00000 00000"
                      required
                    />
                  </div>
                </div>

                <div className="account-field">
                  <label>Password</label>
                  <div className="account-input-wrap">
                    <LockKeyhole size={18} />
                    <input
                      type={showPassword ? "text" : "password"}
                      placeholder="Create a password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      minLength={8}
                      pattern="(?=.*[A-Z])(?=.*[0-9]).{8,}"
                      title="Use at least 8 characters, one uppercase letter and one number."
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>

                  <div className="password-requirements">
                    <p>Password must contain:</p>

                    <span className={password.length >= 8 ? "requirement-met" : ""}>
                      <span className="requirement-icon">{password.length >= 8 ? "✓" : "○"}</span>
                      At least 8 characters
                    </span>

                    <span className={/[A-Z]/.test(password) ? "requirement-met" : ""}>
                      <span className="requirement-icon">{/[A-Z]/.test(password) ? "✓" : "○"}</span>
                      At least one uppercase letter
                    </span>

                    <span className={/[0-9]/.test(password) ? "requirement-met" : ""}>
                      <span className="requirement-icon">{/[0-9]/.test(password) ? "✓" : "○"}</span>
                      At least one number
                    </span>
                  </div>
                </div>

                <div className="account-field">
                  <label>Confirm Password</label>
                  <div className="account-input-wrap">
                    <LockKeyhole size={18} />
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="Re-enter your password"
                      minLength={8}
                      pattern="(?=.*[A-Z])(?=.*[0-9]).{8,}"
                      title="Use at least 8 characters, one uppercase letter and one number."
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() =>
                        setShowConfirmPassword(!showConfirmPassword)
                      }
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirmPassword
                        ? <EyeOff size={18} />
                        : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <label className="account-terms">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(event) => setAcceptedTerms(event.target.checked)}
                  />
                  <span>
                    I agree to the{" "}
                    <Link to="/terms-and-conditions">
                      Terms & Conditions
                    </Link>
                    {" "}and privacy policy.
                  </span>
                </label>

                <button
                  type="submit"
                  className="create-account-button"
                  disabled={!acceptedTerms}
                >
                  Create Account <ArrowRight size={18} />
                </button>
              </form>

              <div className="account-divider">
                <span>ALREADY HAVE AN ACCOUNT?</span>
              </div>

              <p className="account-login">
                Welcome back! <Link to="/login">Sign in</Link>
              </p>
            </div>
          </div>

        </section>
      </main>

      <Footer />
    </>
  );
}



