import { useEffect, useMemo, useState } from "react";
import { Mail, Lock, User, LogIn, UserPlus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import RobotCheck from "../components/RobotCheck.jsx";
import "./AuthPage.css";

function cx(...xs) {
  return xs.filter(Boolean).join(" ");
}

export default function AuthPage() {
  const navigate = useNavigate();
  const { signIn, signUp } = useAuth();

  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(true);

  // Separate robot states for each form
  const [signinRobotOk, setSigninRobotOk] = useState(false);
  const [signupRobotOk, setSignupRobotOk] = useState(false);

  const bg = useMemo(() => "/chahia_pic.png", []);

  const [signin, setSignin] = useState({
    email: "",
    password: ""
  });

  const [signup, setSignup] = useState({
    name: "",
    email: "",
    password: ""
  });

  // Reset robot checks when switching panel
  useEffect(() => {
    setSigninRobotOk(false);
    setSignupRobotOk(false);
  }, [flipped]);

  async function handleSignIn(e) {
    e.preventDefault();

    if (busy) return;

    if (!signin.email.trim() || !signin.password.trim()) {
      alert("Please fill in all sign in fields");
      return;
    }

    if (!signinRobotOk) {
      alert("Please confirm the robot check");
      return;
    }

    try {
      setBusy(true);

      await signIn({
        email: signin.email.trim(),
        password: signin.password,
        remember
      });

      navigate("/");
    } catch (err) {
      alert(err?.message || "Sign in failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignUp(e) {
    e.preventDefault();

    if (busy) return;

    if (!signup.name.trim() || !signup.email.trim() || !signup.password.trim()) {
      alert("Please fill in all sign up fields");
      return;
    }

    if (!signupRobotOk) {
      alert("Please confirm the robot check");
      return;
    }

    try {
      setBusy(true);

      await signUp({
        name: signup.name.trim(),
        email: signup.email.trim(),
        password: signup.password
      });

      alert("Account created successfully");

      setSignup({
        name: "",
        email: "",
        password: ""
      });

      setSignupRobotOk(false);
      setFlipped(false);
    } catch (err) {
      alert(err?.message || "Sign up failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div
        className="auth-bg"
        style={{ backgroundImage: `url(${bg})` }}
      />

      <div className="auth-overlay" />

      <div className="auth-layout">
        <div className="auth-left">
          <div className="auth-badge">
            Chahia • IoT • Blockchain • IA
          </div>

          <h1 className="auth-title">
            Secure Access <span>Dashboard</span>
          </h1>

          <p className="auth-subtitle">
            Plateforme intelligente de traçabilité alimentaire combinant IoT,
            IA et blockchain pour la surveillance en temps réel de la chaîne
            du froid.
          </p>
        </div>

        <div className="auth-right">
          <div className="flip-scene">
            <div className={cx("main-container", flipped && "flipped")}>
              {/* SIGN IN */}
              <div className="auth-panel auth-front">
                <div className="panel-header">
                  <LogIn size={18} />
                  <div>
                    <div className="panel-title">Sign In</div>
                    <div className="panel-sub">Access your dashboard</div>
                  </div>
                </div>

                <form className="auth-form" onSubmit={handleSignIn}>
                  <div className="field">
                    <label>Email</label>

                    <div className="field-box">
                      <Mail size={16} />
                      <input
                        type="email"
                        placeholder="you@example.com"
                        autoComplete="email"
                        value={signin.email}
                        onChange={(e) =>
                          setSignin({ ...signin, email: e.target.value })
                        }
                        required
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label>Password</label>

                    <div className="field-box">
                      <Lock size={16} />
                      <input
                        type="password"
                        placeholder="••••••"
                        autoComplete="current-password"
                        value={signin.password}
                        onChange={(e) =>
                          setSignin({ ...signin, password: e.target.value })
                        }
                        required
                      />
                    </div>
                  </div>

                  <label className="remember-row">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                    />
                    <span>Remember me</span>
                  </label>

                  <RobotCheck
                    key={`signin-${flipped ? "hidden" : "shown"}`}
                    onVerified={setSigninRobotOk}
                  />

                  <button
                    type="submit"
                    className="auth-btn"
                    disabled={busy || !signinRobotOk}
                  >
                    {busy ? "Loading..." : "Sign In"}
                  </button>
                </form>

                <div className="switch-line">
                  <span>No account?</span>
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                  >
                    Sign Up
                  </button>
                </div>
              </div>

              {/* SIGN UP */}
              <div className="auth-panel auth-back">
                <div className="panel-header">
                  <UserPlus size={18} />
                  <div>
                    <div className="panel-title">Sign Up</div>
                    <div className="panel-sub">Create a new account</div>
                  </div>
                </div>

                <form className="auth-form" onSubmit={handleSignUp}>
                  <div className="field">
                    <label>Name</label>

                    <div className="field-box">
                      <User size={16} />
                      <input
                        type="text"
                        placeholder="Your name"
                        autoComplete="name"
                        value={signup.name}
                        onChange={(e) =>
                          setSignup({ ...signup, name: e.target.value })
                        }
                        required
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label>Email</label>

                    <div className="field-box">
                      <Mail size={16} />
                      <input
                        type="email"
                        placeholder="you@example.com"
                        autoComplete="email"
                        value={signup.email}
                        onChange={(e) =>
                          setSignup({ ...signup, email: e.target.value })
                        }
                        required
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label>Password</label>

                    <div className="field-box">
                      <Lock size={16} />
                      <input
                        type="password"
                        placeholder="minimum 6 characters"
                        autoComplete="new-password"
                        value={signup.password}
                        onChange={(e) =>
                          setSignup({ ...signup, password: e.target.value })
                        }
                        required
                        minLength={6}
                      />
                    </div>
                  </div>

                  <RobotCheck
                    key={`signup-${flipped ? "shown" : "hidden"}`}
                    onVerified={setSignupRobotOk}
                  />

                  <button
                    type="submit"
                    className="auth-btn"
                    disabled={busy || !signupRobotOk}
                  >
                    {busy ? "Loading..." : "Create Account"}
                  </button>
                </form>

                <div className="switch-line">
                  <span>Already have an account?</span>
                  <button
                    type="button"
                    onClick={() => setFlipped(false)}
                  >
                    Sign In
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}