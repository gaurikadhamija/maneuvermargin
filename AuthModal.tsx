import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ArrowRight, Mail, Lock, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatReadableError } from '../firebase/config';

type AuthMode = 'login' | 'signup' | 'forgot';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated?: () => void;
  initialPrompt?: string;
}

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
  initialPrompt,
}: AuthModalProps) {
  const {
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const resetMessages = () => {
    setError(null);
    setMessage(null);
  };

  const handleGoogle = async () => {
    resetMessages();
    setBusy(true);
    try {
      await signInWithGoogle();
      onAuthenticated?.();
      onClose();
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'forgot') {
        await sendPasswordReset(email);
        setMessage('Password reset link sent. Check your inbox and spam folder.');
      } else if (mode === 'signup') {
        if (!name.trim()) {
          setError('Enter your full name to create your account.');
          setBusy(false);
          return;
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters.');
          setBusy(false);
          return;
        }
        await signUpWithEmail(name, email, password);
        onAuthenticated?.();
        onClose();
      } else {
        if (!password) {
          setError('Enter your password.');
          setBusy(false);
          return;
        }
        await signInWithEmail(email, password);
        onAuthenticated?.();
        onClose();
      }
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(10, 9, 8, 0.86)' }}
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md mm-panel-deep p-6 md:p-8 relative"
          >
            <button
              onClick={onClose}
              className="absolute top-5 right-5 text-[#A47753] hover:text-[#F4E9DD] transition-colors cursor-pointer"
              aria-label="Close sign in dialog"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="mb-6">
              <div className="font-display text-xs tracking-[0.18em] text-[#D99A65] uppercase mb-2">
                ManeuverMargin Access
              </div>
              <h2 className="font-display text-2xl font-semibold text-[#F4E9DD]">
                {mode === 'login' && 'Sign in to your space'}
                {mode === 'signup' && 'Create engineering account'}
                {mode === 'forgot' && 'Reset your password'}
              </h2>
              {initialPrompt && (
                <p className="text-xs text-[#EBC19C]/80 mt-2 leading-relaxed">
                  {initialPrompt}
                </p>
              )}
            </div>

            {error && (
              <div className="mb-4 p-3 border border-[#C75D4B]/80 bg-[#C75D4B]/12 text-xs text-[#F4E9DD] leading-relaxed">
                {error}
              </div>
            )}
            {message && (
              <div className="mb-4 p-3 border border-[#8CA67B]/80 bg-[#8CA67B]/12 text-xs text-[#F4E9DD] leading-relaxed">
                {message}
              </div>
            )}

            {/* Google Sign-In (Primary configured provider) */}
            {mode !== 'forgot' && (
              <>
                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={busy}
                  className="w-full py-3 px-4 border border-[#45352B] bg-[#27221E] text-[#F4E9DD] hover:border-[#D99A65] transition-colors text-xs font-medium flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                    <path
                      fill="#EBC19C"
                      d="M21.8 12.23c0-.72-.06-1.42-.19-2.09H12v3.95h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.5z"
                    />
                    <path
                      fill="#D99A65"
                      d="M12 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.56c-.92.62-2.09.98-3.47.98-2.66 0-4.92-1.8-5.73-4.22H2.86v2.64A10.22 10.22 0 0 0 12 22z"
                    />
                    <path
                      fill="#A47753"
                      d="M6.27 13.73a6.12 6.12 0 0 1 0-3.9V7.19H2.86a10.22 10.22 0 0 0 0 9.18l3.41-2.64z"
                    />
                    <path
                      fill="#F4E9DD"
                      d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.98 14.76 2 12 2a10.22 10.22 0 0 0-9.14 5.19l3.41 2.64C7.08 7.85 9.34 6.05 12 6.05z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                <div className="my-5 flex items-center gap-3 text-[11px] text-[#A47753]">
                  <span className="h-[1px] flex-1 bg-[#45352B]" />
                  <span>or use email</span>
                  <span className="h-[1px] flex-1 bg-[#45352B]" />
                </div>
              </>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <label className="block space-y-1.5">
                  <span className="text-[11px] text-[#A47753]">Full name</span>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#A47753] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="w-full bg-[#100F0E] border border-[#45352B] pl-10 pr-3 py-2.5 text-sm text-[#F4E9DD] placeholder:text-[#A47753]/50 focus:outline-none focus:border-[#D99A65]"
                    />
                  </div>
                </label>
              )}

              <label className="block space-y-1.5">
                <span className="text-[11px] text-[#A47753]">Email address</span>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#A47753] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="engineer@domain.edu"
                    className="w-full bg-[#100F0E] border border-[#45352B] pl-10 pr-3 py-2.5 text-sm text-[#F4E9DD] placeholder:text-[#A47753]/50 focus:outline-none focus:border-[#D99A65]"
                  />
                </div>
              </label>

              {mode !== 'forgot' && (
                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#A47753]">Password</span>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          resetMessages();
                          setMode('forgot');
                        }}
                        className="text-[#D99A65] hover:text-[#EBC19C] cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#A47753] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full bg-[#100F0E] border border-[#45352B] pl-10 pr-3 py-2.5 text-sm text-[#F4E9DD] placeholder:text-[#A47753]/50 focus:outline-none focus:border-[#D99A65]"
                    />
                  </div>
                </label>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold tracking-wide hover:bg-[#EBC19C] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <span>
                  {busy
                    ? 'Please wait...'
                    : mode === 'login'
                      ? 'Sign In'
                      : mode === 'signup'
                        ? 'Create Account'
                        : 'Send Reset Link'}
                </span>
                {!busy && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-[#45352B]/65 text-center text-xs text-[#A47753]">
              {mode === 'login' && (
                <span>
                  New to ManeuverMargin?{' '}
                  <button
                    onClick={() => {
                      resetMessages();
                      setMode('signup');
                    }}
                    className="text-[#EBC19C] hover:underline cursor-pointer"
                  >
                    Create an account
                  </button>
                </span>
              )}
              {mode === 'signup' && (
                <span>
                  Already have an account?{' '}
                  <button
                    onClick={() => {
                      resetMessages();
                      setMode('login');
                    }}
                    className="text-[#EBC19C] hover:underline cursor-pointer"
                  >
                    Sign in
                  </button>
                </span>
              )}
              {mode === 'forgot' && (
                <button
                  onClick={() => {
                    resetMessages();
                    setMode('login');
                  }}
                  className="text-[#EBC19C] hover:underline cursor-pointer"
                >
                  Back to sign in
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
