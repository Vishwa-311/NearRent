import { useEffect, useRef, useState } from 'react';
import { useAction } from '../../hooks/useAction';
import { useAuth } from '../../hooks/useAuth';
import Alert from '../ui/Alert';

// Public OAuth client ID from Google Cloud Console (safe to ship in the bundle).
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

// Google's sign-in script, loaded once on first use and shared by every button.
let scriptPromise;
function loadGoogleScript() {
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve(window.google);
    script.onerror = () => {
      scriptPromise = undefined; // allow a retry on the next visit
      reject(new Error('Google sign-in could not load'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

// "Sign up with Google" / "Continue with Google" button.
// Google shows its own account picker in a popup, then hands us a signed ID token;
// the API verifies it and logs the person in (creating the account the first time).
// <GuestRoute> then redirects, as after a password login.
// `text` is one of Google's labels: 'signup_with', 'continue_with' or 'signin_with'.
export default function GoogleSignIn({ text = 'continue_with' }) {
  const { loginWithGoogle } = useAuth();
  const { busy, error, run } = useAction();
  const slotRef = useRef(null);
  const [state, setState] = useState(CLIENT_ID ? 'loading' : 'unconfigured');

  // Google keeps the callback from initialize(); route it through a ref so it always
  // calls the latest render's function.
  const onCredential = useRef(null);
  useEffect(() => {
    onCredential.current = (credential) => run(() => loginWithGoogle(credential));
  });

  useEffect(() => {
    if (!CLIENT_ID) {
      // For whoever deploys the app; visitors see a plain message instead.
      console.warn('Google sign-in is off: set VITE_GOOGLE_CLIENT_ID (see README, "Google sign-in").');
      return undefined;
    }
    let cancelled = false;
    loadGoogleScript()
      .then((google) => {
        const slot = slotRef.current;
        if (cancelled || !slot) return;
        google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (response) => onCredential.current(response.credential),
          ux_mode: 'popup',
          context: text === 'signup_with' ? 'signup' : 'signin',
        });
        google.accounts.id.renderButton(slot, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text,
          logo_alignment: 'center',
          width: Math.min(400, slot.offsetWidth), // Google's maximum is 400px
        });
        setState('ready');
      })
      .catch(() => !cancelled && setState('failed'));
    return () => {
      cancelled = true;
    };
  }, [text]);

  return (
    <div className="google-signin">
      <Alert>{error}</Alert>
      {state === 'unconfigured' && (
        <Alert type="info">Google sign-in isn&apos;t available right now. Please try again later.</Alert>
      )}
      {state === 'failed' && (
        <Alert>Google sign-in couldn&apos;t load. Check your connection or ad blocker, then refresh the page.</Alert>
      )}
      {/* Fixed height, so the card doesn't jump when Google's button appears. */}
      {(state === 'loading' || state === 'ready') && (
        <div ref={slotRef} className={`google-signin__slot ${busy ? 'is-busy' : ''}`} aria-busy={busy} />
      )}
      {busy && <p className="google-signin__status text-muted">Signing you in...</p>}
    </div>
  );
}
