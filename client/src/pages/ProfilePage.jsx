import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { updateProfile, changePassword } from '../api/auth';
import { useForm } from '../hooks/useForm';
import { formatMonthYear } from '../utils/format';
import { validatePassword, validateProfile } from '../utils/validation';
import FormField from '../components/ui/FormField';
import Alert from '../components/ui/Alert';
import Avatar from '../components/ui/Avatar';

function ProfileForm() {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const { values: form, errors, status, submitting: saving, handleChange, handleSubmit } = useForm({
    initialValues: {
      name: user.name || '',
      phone: user.phone || '',
      city: user.city || '',
      bio: user.bio || '',
      avatarUrl: user.avatarUrl || '',
    },
    validate: validateProfile,
    onSubmit: async (values) => {
      updateUser(await updateProfile(values));
      navigate('/'); // saved: back to browsing
    },
  });

  return (
    <form className="card form" onSubmit={handleSubmit} noValidate>
      <h2>Profile details</h2>
      <Alert type={status.type}>{status.message}</Alert>
      <FormField label="Full name" name="name" value={form.name} onChange={handleChange} error={errors.name} />
      <div className="form-row">
        <FormField
          label="Phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          required
          value={form.phone}
          onChange={handleChange}
          error={errors.phone}
        />
        <FormField
          label="City"
          name="city"
          autoComplete="address-level2"
          required
          value={form.city}
          onChange={handleChange}
          error={errors.city}
        />
      </div>
      <FormField
        label="Profile photo link (optional)"
        name="avatarUrl"
        type="url"
        placeholder="https://..."
        hint="A link to a picture of you, shown next to your name. Leave empty to show your initial."
        value={form.avatarUrl}
        onChange={handleChange}
        error={errors.avatarUrl}
      />
      <FormField
        label="About you"
        name="bio"
        as="textarea"
        rows={3}
        maxLength={500}
        value={form.bio}
        onChange={handleChange}
        error={errors.bio}
      />
      <button type="submit" className="btn btn--primary" disabled={saving}>
        {saving ? 'Saving...' : 'Save profile'}
      </button>
    </form>
  );
}

function PasswordForm() {
  const { setSession } = useAuth();
  const empty = { currentPassword: '', newPassword: '', confirmPassword: '' };
  const { values: form, setValues, errors, status, submitting: saving, handleChange, handleSubmit } = useForm({
    initialValues: empty,
    validate: (values) => {
      const clientErrors = {};
      if (!values.currentPassword) clientErrors.currentPassword = 'Current password is required';
      const pwError = validatePassword(values.newPassword);
      if (pwError) clientErrors.newPassword = pwError;
      if (values.newPassword !== values.confirmPassword) clientErrors.confirmPassword = 'Passwords do not match';
      return clientErrors;
    },
    onSubmit: async ({ currentPassword, newPassword }) => {
      setSession(await changePassword({ currentPassword, newPassword })); // the server issues a fresh token
      setValues(empty);
    },
    successMessage: 'Password updated.',
  });

  return (
    <form className="card form" onSubmit={handleSubmit} noValidate>
      <h2>Change password</h2>
      <Alert type={status.type}>{status.message}</Alert>
      <FormField
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        value={form.currentPassword}
        onChange={handleChange}
        error={errors.currentPassword}
      />
      <FormField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        value={form.newPassword}
        onChange={handleChange}
        error={errors.newPassword}
      />
      <FormField
        label="Confirm new password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        value={form.confirmPassword}
        onChange={handleChange}
        error={errors.confirmPassword}
      />
      <button type="submit" className="btn btn--outline" disabled={saving}>
        {saving ? 'Updating...' : 'Update password'}
      </button>
    </form>
  );
}

export default function ProfilePage() {
  const { user } = useAuth();
  const memberSince = formatMonthYear(user.createdAt);

  return (
    <section>
      <div className="profile-header">
        <Avatar user={user} size="lg" />
        <div>
          <h1>{user.name}</h1>
          <p className="text-muted">
            {user.email} · Member since {memberSince}
          </p>
        </div>
      </div>

      <div className="profile-grid">
        <ProfileForm />
        {/* Accounts created with Google have no password to change. */}
        {user.hasPassword === false ? (
          <div className="card">
            <h2>Sign-in</h2>
            <p className="text-muted">You sign in with your Google account ({user.email}), so there&apos;s no password to manage here.</p>
          </div>
        ) : (
          <PasswordForm />
        )}
      </div>
    </section>
  );
}
