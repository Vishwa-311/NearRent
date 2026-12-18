import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useForm } from '../hooks/useForm';
import { validateLogin } from '../utils/validation';
import FormField from '../components/ui/FormField';
import Alert from '../components/ui/Alert';
import GoogleSignIn from '../components/auth/GoogleSignIn';

export default function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();

  const { values: form, errors, status, submitting, handleChange, handleSubmit } = useForm({
    initialValues: { email: '', password: '' },
    validate: validateLogin,
    // On success the user is set in AuthProvider and <GuestRoute> redirects
    // (back to the page that required login, if there was one).
    onSubmit: login,
  });

  return (
    <section className="auth-page">
      <div className="card auth-card">
        <h1>Welcome back</h1>
        <p className="text-muted">Log in to rent or lend items.</p>

        <GoogleSignIn text="continue_with" />
        <p className="auth-divider">
          <span>or log in with email</span>
        </p>

        <form className="form" onSubmit={handleSubmit} noValidate>
          <Alert type={status.type}>{status.message}</Alert>
          <FormField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={handleChange}
            error={errors.email}
          />
          <FormField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={form.password}
            onChange={handleChange}
            error={errors.password}
          />
          <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
            {submitting ? 'Logging in...' : 'Log in'}
          </button>
        </form>

        <p className="auth-card__footer">
          New here?{' '}
          {/* Pass the original destination along in case they sign up instead */}
          <Link to="/register" state={location.state}>
            Create an account
          </Link>
        </p>
      </div>
    </section>
  );
}
