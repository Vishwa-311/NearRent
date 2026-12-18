import { Link, useLocation } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import GoogleSignIn from '../components/auth/GoogleSignIn';

// New accounts are created with Google only, so every member's email address is one
// Google has verified (no made-up addresses). On success <GuestRoute> redirects.
export default function RegisterPage() {
  const location = useLocation();

  return (
    <section className="auth-page">
      <div className="card auth-card">
        <h1>Create your account</h1>
        <p className="text-muted">One account to rent items and list your own.</p>

        <div className="auth-card__body">
          <GoogleSignIn text="signup_with" />
          <p className="auth-note">
            <ShieldCheck size={18} strokeWidth={2} aria-hidden="true" />
            <span>
              We use your Google account so every member has a verified email. We only receive your name, email
              address and profile photo, never your Google password.
            </span>
          </p>
        </div>

        <p className="auth-card__footer">
          Already have an account?{' '}
          <Link to="/login" state={location.state}>
            Log in
          </Link>
        </p>
      </div>
    </section>
  );
}
