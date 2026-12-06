import React, { useState } from 'react';
import {
  UserAccount,
  CompanyLoginChoice,
  ForgotPasswordLookupResult,
  rssCoreRegister,
  rssCoreLogin,
  rssCoreSelectCompany,
  rssCoreLookupForgotPassword,
  rssCoreVerifyPasswordReset,
  rssCoreResetPassword,
  rssCoreResendRegistrationOtp,
  rssCoreVerifyRegistrationOtp,

  getOrCreateLoginDeviceId,
  rssCoreVerifyLoginDeviceOtp,} from '../utils/authStore';
import { DEFAULT_APP_LOGO_URL } from './RSSLogo';
import { ThemeMode, ThemeToggle } from './ThemeToggle';
import {
  Lock,
  User,
  UserPlus,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  Building2,
  Mail,
  Phone,
  KeyRound,
  Copy,
  Check,
} from 'lucide-react';

interface LoginPageProps {
  onLoginSuccess: (user: UserAccount) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  currency: string;
}

const PRESET_SECURITY_QUESTIONS = [
  'What is the name of your first business or school?',
  'What city were you born in?',
  'What is your favorite accounting bank or branch name?',
  'What was the name of your childhood best friend?',
  'Custom security question...',
];

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  theme,
  onToggleTheme,
}) => {
  const [tab, setTab] = useState<'login' | 'register' | 'forgot' | 'verify'>('login');

  // Sign In state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [companyChoices, setCompanyChoices] = useState<CompanyLoginChoice[]>([]);
  const [companySelectionToken, setCompanySelectionToken] = useState('');
  const [deviceChallenge, setDeviceChallenge] = useState<{ challengeId: string; maskedEmail: string; message: string } | null>(null);
  const [deviceOtpCode, setDeviceOtpCode] = useState('');

  // Register Customer Workspace state
  const [regFullName, setRegFullName] = useState('');
  const [regBusinessName, setRegBusinessName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regWhatsappPhone, setRegWhatsappPhone] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regSecurityPreset, setRegSecurityPreset] = useState(PRESET_SECURITY_QUESTIONS[0]);
  const [regCustomQuestion, setRegCustomQuestion] = useState('');
  const [regSecurityAnswer, setRegSecurityAnswer] = useState('');

  // Post-registration Recovery Key acknowledgment screen
  const [registeredResult, setRegisteredResult] = useState<{
    user: UserAccount;
    recoveryKey: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [pendingVerification, setPendingVerification] = useState<{ email: string; password: string; fullName: string } | null>(null);
  const [verificationCode, setVerificationCode] = useState('');

  // Forgot Password state
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotLookup, setForgotLookup] = useState<ForgotPasswordLookupResult | null>(null);
  const [forgotStep, setForgotStep] = useState<'email' | 'otp' | 'password'>('email');
  const [forgotResetToken, setForgotResetToken] = useState('');
  const [forgotProof, setForgotProof] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const switchTab = (next: 'login' | 'register' | 'forgot' | 'verify') => {
    setTab(next);
    if (next !== 'verify') {
      setPendingVerification(null);
      setVerificationCode('');
    }
    setError(null);
    setSuccessMsg(null);
    setShowPassword(false);
    if (next !== 'forgot') {
      setForgotLookup(null);
      setForgotStep('email');
      setForgotResetToken('');
      setForgotProof('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
    } else {
      setForgotStep('email');
      setForgotLookup(null);
      setForgotResetToken('');
      setForgotProof('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!loginIdentifier.trim() || !loginPassword) {
      setError('Please enter your Email or Username and Password.');
      return;
    }

    setIsBusy(true);
    try {
      const result = await rssCoreLogin(loginIdentifier.trim(), loginPassword, getOrCreateLoginDeviceId());
      if (result.requiresDeviceVerification && result.challengeId) {
        setDeviceChallenge({ challengeId: result.challengeId, maskedEmail: result.maskedEmail || '', message: result.message || 'Enter the verification code sent to your registered email.' });
        setDeviceOtpCode(''); setIsBusy(false); return;
      }
      if (result.requiresCompanySelection && result.selectionToken && result.companies) {
        setCompanySelectionToken(result.selectionToken);
        setCompanyChoices(result.companies);
        setSuccessMsg('Sign-in verified. Select the company ledger you want to open.');
        setIsBusy(false);
        return;
      }
      if (!result.user) throw new Error('Unable to complete sign-in.');
      setSuccessMsg(`Welcome back, ${result.user.fullName}! Opening isolated workspace...`);
      setTimeout(() => {
        onLoginSuccess(result.user!);
      }, 300);
    } catch (err: any) {
      const message = err?.message || 'Invalid email/username or password.';
      if (String(message).toLowerCase().includes('verify your email') && loginIdentifier.includes('@')) {
        const email = loginIdentifier.trim().toLowerCase();
        setPendingVerification({ email, password: loginPassword, fullName: '' });
        setVerificationCode('');
        setTab('verify');
        try {
          const resend = await rssCoreResendRegistrationOtp(email);
          if (resend.legacyVerificationLink) {
            switchTab('login');
            setSuccessMsg(resend.message);
          } else {
            setSuccessMsg(resend.message || 'A new verification code has been sent if this account requires verification.');
          }
          setError(null);
        } catch (resendError: any) {
          setError(resendError?.message || message);
        }
      } else {
        setError(message);
      }
      setIsBusy(false);
    }
  };

  const handleSelectCompany = async (choice: CompanyLoginChoice) => {
    if (!companySelectionToken) return;
    setError(null);
    setIsBusy(true);
    try {
      const result = await rssCoreSelectCompany(companySelectionToken, choice.staffId, getOrCreateLoginDeviceId());
      if (result.requiresDeviceVerification && result.challengeId) {
        setCompanyChoices([]); setCompanySelectionToken('');
        setDeviceChallenge({ challengeId: result.challengeId, maskedEmail: result.maskedEmail || '', message: result.message || 'Enter the verification code sent to your registered email.' });
        setDeviceOtpCode(''); setIsBusy(false); return;
      }
      if (!result.user) throw new Error('Unable to open the selected company.');
      const user = result.user;
      setCompanyChoices([]);
      setCompanySelectionToken('');
      setSuccessMsg(`Opening ${choice.businessName}...`);
      setTimeout(() => onLoginSuccess(user), 250);
    } catch (err: any) {
      setError(err?.message || 'Unable to open this company.');
      setIsBusy(false);
    }
  };

  const handleVerifyLoginDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deviceChallenge || !/^\d{6}$/.test(deviceOtpCode.trim())) { setError('Enter the six-digit verification code.'); return; }
    setError(null); setIsBusy(true);
    try {
      const { user } = await rssCoreVerifyLoginDeviceOtp(deviceChallenge.challengeId, deviceOtpCode.trim(), getOrCreateLoginDeviceId());
      setDeviceChallenge(null); setDeviceOtpCode('');
      setSuccessMsg(`Welcome back, ${user.fullName}! Opening isolated workspace...`);
      setTimeout(() => onLoginSuccess(user), 250);
    } catch (err: any) {
      setError(err?.message || 'Device verification failed.'); setIsBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!regFullName.trim() || !regEmail.trim() || !regWhatsappPhone.trim()) {
      setError('Please fill in Full Name, Email Address and WhatsApp Number.');
      return;
    }
    if (!/^\+[1-9]\d{7,14}$/.test(regWhatsappPhone.trim())) {
      setError('Enter your WhatsApp number in international format, for example +94771234567.');
      return;
    }
    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }
    setIsBusy(true);
    try {
      const res = await rssCoreRegister({
        fullName: regFullName.trim(),
        businessName: regBusinessName.trim() || regFullName.trim(),
        email: regEmail.trim().toLowerCase(),
        whatsappPhone: regWhatsappPhone.trim(),
        username: regEmail.trim().split('@')[0],
        password: regPassword,
      });
      if (res.emailVerificationRequired) {
        setPendingVerification({
          email: regEmail.trim().toLowerCase(),
          password: regPassword,
          fullName: regFullName.trim(),
        });
        setVerificationCode('');
        setTab('verify');
        setSuccessMsg(`Your verification code has been sent by WhatsApp or, if unavailable, to ${regEmail.trim().toLowerCase()} by email.`);
      } else if (!res.token) {
        setTab('login');
        setLoginIdentifier(regEmail.trim().toLowerCase());
        setSuccessMsg(res.message || 'Account created. Please sign in.');
      } else {
        setRegisteredResult({ user: res.user, recoveryKey: res.recoveryKey });
        setSuccessMsg(`RSS Core workspace created for ${res.user.businessName || res.user.fullName}!`);
      }
    } catch (err: any) {
      const message = err?.message || 'Registration failed. Please verify your details.';
      if (String(message).toLowerCase().includes('verification') || String(message).toLowerCase().includes('account was created') || String(message).toLowerCase().includes('requesting another code')) {
        setPendingVerification({
          email: regEmail.trim().toLowerCase(),
          password: regPassword,
          fullName: regFullName.trim(),
        });
        setVerificationCode('');
        setTab('verify');
      }
      setError(message);
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingVerification) return;
    const code = verificationCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the six-digit verification code.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      const verification = await rssCoreVerifyRegistrationOtp(pendingVerification.email, code);
      if (verification.approvalStatus === 'pending') {
        setPendingVerification(null);
        setVerificationCode('');
        setTab('login');
        setSuccessMsg('Email verified successfully. Your RSS Account Ledger registration is now waiting for administrator approval. You can sign in after it is approved.');
        return;
      }
      const result = await rssCoreLogin(pendingVerification.email, pendingVerification.password, getOrCreateLoginDeviceId());
      if (result.requiresDeviceVerification && result.challengeId) {
        setDeviceChallenge({ challengeId: result.challengeId, maskedEmail: result.maskedEmail || '', message: result.message || 'Enter the verification code sent to your registered email.' });
        setDeviceOtpCode('');
        setPendingVerification(null);
        setVerificationCode('');
        setTab('login');
        setIsBusy(false);
        return;
      }
      if (!result.user) throw new Error('Email verified, but sign-in could not be completed. Please sign in.');
      const verifiedUser = result.user;
      setPendingVerification(null);
      setVerificationCode('');
      setSuccessMsg('Email verified. Opening your Ledger workspace...');
      setTimeout(() => onLoginSuccess(verifiedUser), 300);
    } catch (err: any) {
      setError(err?.message || 'Email verification failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleResendRegistrationCode = async () => {
    if (!pendingVerification) return;
    setError(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      const result = await rssCoreResendRegistrationOtp(pendingVerification.email);
      if (result.legacyVerificationLink) {
        switchTab('login');
        setSuccessMsg(result.message);
      } else {
        setSuccessMsg(result.message || 'If the account needs verification, a new code has been sent.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to resend the verification code.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleLookupAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!forgotIdentifier.trim()) {
      setError('Enter your registered email address.');
      return;
    }

    setIsBusy(true);
    try {
      const lookup = await rssCoreLookupForgotPassword(forgotIdentifier.trim().toLowerCase());
      if (!lookup.found) {
        setError('If an account is registered for this email, a reset code will be sent.');
        setForgotLookup(null);
      } else {
        setForgotLookup(lookup);
        setForgotStep('otp');
        setForgotResetToken('');
        setForgotProof('');
        setSuccessMsg('If an account is registered for this email, a six-digit reset code has been sent. Check your inbox.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to look up account.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyForgotOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!/^\d{6}$/.test(forgotProof.trim())) {
      setError('Enter the six-digit reset code sent to your email.');
      return;
    }
    setIsBusy(true);
    try {
      const verified = await rssCoreVerifyPasswordReset(forgotIdentifier.trim(), forgotProof.trim());
      setForgotResetToken(verified.resetToken);
      setForgotStep('password');
      setForgotProof('');
      setSuccessMsg('Email verified. You can now choose a new password.');
    } catch (err: any) {
      setError(err?.message || 'The reset code could not be verified.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!forgotResetToken) {
      setError('Verify the email reset code before choosing a new password.');
      setForgotStep('otp');
      return;
    }
    if (forgotNewPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsBusy(true);
    try {
      const res = await rssCoreResetPassword({
        identifier: forgotIdentifier.trim().toLowerCase(),
        resetToken: forgotResetToken,
        newPassword: forgotNewPassword,
      });
      setTab('login');
      setLoginIdentifier(forgotIdentifier.trim().toLowerCase());
      setLoginPassword('');
      setForgotLookup(null);
      setForgotStep('email');
      setForgotResetToken('');
      setForgotProof('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      setSuccessMsg(res.message || 'Password updated! Sign in with your new password.');
    } catch (err: any) {
      setError(err?.message || 'Unable to reset your password.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyRecoveryKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div className="min-h-screen min-h-dvh w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-start sm:justify-between gap-5 sm:gap-6 p-3 sm:p-6 relative overflow-x-hidden">
      {/* Subtle Ambient Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] bg-emerald-500/10 dark:bg-emerald-600/10 blur-[140px] rounded-full pointer-events-none" />

      {/* Top Platform Header Bar with Theme Toggle */}
      <div className="w-full max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-y-2 relative z-10">
        <div className="flex items-center gap-2 min-w-0 text-[10px] sm:text-xs leading-tight font-semibold text-slate-600 dark:text-slate-400">
          <img
            src={DEFAULT_APP_LOGO_URL}
            alt="Razeen Smart Solution"
            className="h-7 max-w-[150px] w-auto object-contain"
          />
          <span>Razeen Smart Solution · RSS Core Ecosystem</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hidden sm:inline">
            {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
          </span>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </div>

      {/* Main Centered Auth Card */}
      <div className="w-full max-w-md min-w-0 mx-auto my-2 sm:my-6 relative z-10 space-y-4 sm:space-y-5">
        {/* Brand Logo Header */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center justify-center rounded-2xl bg-white p-2 shadow-lg border border-slate-200 dark:border-slate-800 mx-auto">
            <img
              src={DEFAULT_APP_LOGO_URL}
              alt="Razeen Smart Solution Account Ledger Logo"
              className="h-12 sm:h-16 max-w-[280px] w-auto object-contain"
            />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              RSS Account Ledger
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Private Multi-Customer Ledgers · WhatsApp / Email Verification &amp; Staff Sync
            </p>
          </div>
        </div>

        {/* Registration Complete -> Recovery Key Display */}
        {registeredResult ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-4 sm:p-6 space-y-4 text-xs">
            <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-6 h-6 shrink-0" />
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Customer Workspace Created!
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Saved {registeredResult.user.email} securely in RSS Core Ecosystem.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
              <div className="font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 shrink-0" />
                <span>Save Your RSS Core Recovery Key</span>
              </div>
              <p className="text-[11px] text-amber-800 dark:text-amber-200/90 leading-relaxed">
                Keep this recovery key in a safe place. You can use it anytime alongside your Security Question to reset your password offline or online.
              </p>
              <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-950 border border-amber-300 dark:border-amber-700 rounded-lg px-3 py-2 font-mono text-sm font-bold text-slate-900 dark:text-emerald-400">
                <span className="tracking-wider select-all">{registeredResult.recoveryKey}</span>
                <button
                  type="button"
                  onClick={() => handleCopyRecoveryKey(registeredResult.recoveryKey)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-sans font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200"
                >
                  {copiedKey ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Key</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onLoginSuccess(registeredResult.user)}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-lg shadow-emerald-900/20 transition-colors flex items-center justify-center gap-2"
            >
              <span>Continue to My Ledger</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            {/* Tab Switcher */}
            {tab !== 'verify' && (
            <div className="grid grid-cols-3 border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 p-1.5 gap-1">
              <button
                type="button"
                onClick={() => switchTab('login')}
                className={`py-2 text-xs font-bold rounded-xl transition-all ${
                  tab === 'login'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/60'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchTab('register')}
                className={`py-2 text-xs font-bold rounded-xl transition-all ${
                  tab === 'register'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/60'
                }`}
              >
                Register
              </button>
              <button
                type="button"
                onClick={() => switchTab('forgot')}
                className={`py-2 text-xs font-bold rounded-xl transition-all ${
                  tab === 'forgot'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/60'
                }`}
              >
                Restore Password
              </button>
            </div>
            )}

            <div className="p-4 sm:p-6 space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-400 text-xs">
                  {error}
                </div>
              )}

              {successMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* EMAIL VERIFICATION */}
              {tab === 'verify' && pendingVerification && (
                <form onSubmit={handleVerifyRegistration} className="space-y-4 text-xs">
                  <div className="text-center space-y-2">
                    <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center">
                      <Mail className="w-6 h-6 text-emerald-700 dark:text-emerald-300" />
                    </div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">Verify your email address</h2>
                    <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                      Check your WhatsApp first. If WhatsApp delivery is unavailable, check the email address <strong className="text-slate-700 dark:text-slate-200">{pendingVerification.email}</strong> for the same code.
                      The code expires after 10 minutes.
                    </p>
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-300 mb-1.5 font-semibold">Verification Code</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      autoFocus
                      value={verificationCode}
                      onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="w-full text-center tracking-[0.45em] text-2xl font-mono font-bold px-3 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isBusy || verificationCode.trim().length !== 6}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold rounded-xl shadow-md transition-colors"
                  >
                    {isBusy ? 'Verifying...' : 'Verify & Continue'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleResendRegistrationCode}
                    className="w-full py-2.5 border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 font-semibold rounded-xl disabled:opacity-60"
                  >
                    {isBusy ? 'Please wait...' : 'Resend Verification Code'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => switchTab('login')}
                    className="w-full py-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Back to Sign In
                  </button>
                </form>
              )}

              {/* SIGN IN */}
              {tab === 'login' && (
                deviceChallenge ? (
                  <form onSubmit={handleVerifyLoginDevice} className="space-y-4 text-xs">
                    <div className="text-center space-y-2">
                      <div className="mx-auto w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center"><Lock className="w-6 h-6 text-emerald-700 dark:text-emerald-300" /></div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">Verify This Device</h2>
                      <p className="text-slate-500 dark:text-slate-400">{deviceChallenge.message}</p>
                      <p className="font-semibold text-slate-700 dark:text-slate-200">{deviceChallenge.maskedEmail}</p>
                      <p className="text-slate-500 dark:text-slate-400">The code expires in 10 minutes. This device will be trusted after successful verification.</p>
                    </div>
                    <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={deviceOtpCode}
                      onChange={(e) => setDeviceOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit code"
                      className="w-full px-3.5 py-3 text-center tracking-[0.4em] text-lg font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                    <button type="submit" disabled={isBusy || deviceOtpCode.length !== 6} className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold rounded-xl shadow-md">{isBusy ? 'Verifying...' : 'Verify & Sign In'}</button>
                    <button type="button" disabled={isBusy} onClick={() => { setDeviceChallenge(null); setDeviceOtpCode(''); setLoginPassword(''); setError(null); }} className="w-full py-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">Back to Sign In</button>
                  </form>
                ) : companyChoices.length > 0 ? (
                  <div className="space-y-3 text-xs">
                    <div className="text-center space-y-1">
                      <Building2 className="w-8 h-8 mx-auto text-emerald-600" />
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">Choose Company Ledger</h2>
                      <p className="text-slate-500 dark:text-slate-400">Your login is verified. Select which company's data you want to access.</p>
                    </div>
                    {companyChoices.map((choice) => (
                      <button
                        key={choice.staffId}
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSelectCompany(choice)}
                        className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 text-left transition-colors disabled:opacity-60"
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0">
                            <Building2 className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                          </span>
                          <span className="min-w-0">
                            <span className="block font-bold text-slate-900 dark:text-white truncate">{choice.businessName}</span>
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400">{choice.role}</span>
                          </span>
                        </span>
                        <ArrowRight className="w-4 h-4 shrink-0 text-emerald-600" />
                      </button>
                    ))}
                    <button type="button" onClick={() => { setCompanyChoices([]); setCompanySelectionToken(''); setSuccessMsg(null); }} className="w-full py-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
                      Back to Sign In
                    </button>
                  </div>
                ) : (
                <form onSubmit={handleSignIn} className="space-y-4 text-xs">
                  <div>
                    <label className="block text-slate-600 dark:text-slate-300 mb-1.5 font-semibold">
                      Email Address
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        autoFocus
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="you@company.com"
                        autoComplete="email"
                        className="w-full min-w-0 px-3.5 py-2.5 pl-9 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="font-semibold text-slate-600 dark:text-slate-300">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchTab('forgot')}
                        className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium text-[11px]"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter password..."
                        autoComplete="current-password"
                        className="w-full min-w-0 px-3.5 py-2.5 pl-9 pr-9 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold rounded-xl shadow-md transition-colors flex items-center justify-center gap-2"
                  >
                    <span>{isBusy ? 'Signing In...' : 'Sign In to Workspace'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <div className="pt-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
                    New customer?{' '}
                    <button
                      type="button"
                      onClick={() => switchTab('register')}
                      className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline"
                    >
                      Register an isolated ledger workspace
                    </button>
                  </div>
                </form>
                )
              )}

              {/* REGISTER CUSTOMER WORKSPACE */}
              {tab === 'register' && (
                <form onSubmit={handleRegister} className="space-y-3.5 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-600 dark:text-slate-300 mb-1 font-semibold">
                        Full Name *
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          value={regFullName}
                          onChange={(e) => setRegFullName(e.target.value)}
                          placeholder="Your Name"
                          autoComplete="name"
                          className="w-full px-3 py-2 pl-8 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-600 dark:text-slate-300 mb-1 font-semibold">
                        Business / Company
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={regBusinessName}
                          onChange={(e) => setRegBusinessName(e.target.value)}
                          placeholder="Company Ledger Name"
                          className="w-full px-3 py-2 pl-8 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-600 dark:text-slate-300 mb-1 font-semibold">
                        Email (RSS Core) *
                      </label>
                      <div className="relative">
                        <input
                          type="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="owner@company.com"
                          autoComplete="email"
                          className="w-full px-3 py-2 pl-8 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-600 dark:text-slate-300 mb-1 font-semibold">
                        WhatsApp Number *
                      </label>
                      <div className="relative">
                        <input
                          type="tel"
                          required
                          value={regWhatsappPhone}
                          onChange={(e) => setRegWhatsappPhone(e.target.value.replace(/[^0-9+]/g, ''))}
                          placeholder="+94771234567"
                          autoComplete="tel"
                          inputMode="tel"
                          className="w-full px-3 py-2 pl-8 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1">We’ll send your verification code here first. Email is used automatically if WhatsApp is unavailable.</p>
                    </div>

                    <div>
                      <label className="block text-slate-600 dark:text-slate-300 mb-1 font-semibold">
                        Username *
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          value={regUsername}
                          onChange={(e) => setRegUsername(e.target.value)}
                          placeholder="e.g. riyaz_admin"
                          autoComplete="username"
                          className="w-full px-3 py-2 pl-8 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-600 dark:text-slate-300 mb-1 font-semibold">
                        Password (min 8) *
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Password"
                          autoComplete="new-password"
                          className="w-full px-3 py-2 pl-8 pr-8 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-600 dark:text-slate-300 mb-1 font-semibold">
                        Confirm Password *
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder="Confirm password"
                        autoComplete="new-password"
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold rounded-xl shadow-md transition-colors flex items-center justify-center gap-2"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{isBusy ? 'Creating Isolated Workspace...' : 'Create Customer Account'}</span>
                  </button>
                </form>
              )}

              {/* FORGOT PASSWORD */}
              {tab === 'forgot' && (
                <div className="space-y-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-slate-900 dark:text-white">Restore or change your password</div>
                    <div className="text-[10px] font-semibold text-slate-500">Step {forgotStep === 'email' ? '1' : forgotStep === 'otp' ? '2' : '3'} of 3</div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5" aria-label="Password reset progress">
                    {(['email', 'otp', 'password'] as const).map((step, index) => (
                      <div key={step} className={`h-1.5 rounded-full ${index <= (forgotStep === 'email' ? 0 : forgotStep === 'otp' ? 1 : 2) ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'}`} />
                    ))}
                  </div>

                  {forgotStep === 'email' && (
                    <form onSubmit={handleLookupAccount} className="space-y-4">
                      <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                        First enter the email address registered with RSS Account Ledger. We will send a six-digit reset code if the account is eligible.
                      </p>
                      <div>
                        <label className="block text-slate-600 dark:text-slate-300 mb-1.5 font-semibold">Registered Email Address</label>
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          value={forgotIdentifier}
                          onChange={(e) => setForgotIdentifier(e.target.value)}
                          placeholder="you@company.com"
                          className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <button type="submit" disabled={isBusy} className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold rounded-xl transition-colors flex items-center justify-center gap-2">
                        <span>{isBusy ? 'Checking email...' : 'Continue'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </form>
                  )}

                  {forgotStep === 'otp' && (
                    <form onSubmit={handleVerifyForgotOtp} className="space-y-4">
                      <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                        Enter the six-digit code sent to <strong className="text-slate-800 dark:text-slate-200">{forgotLookup?.maskedEmail || forgotIdentifier}</strong>. The code expires after 10 minutes.
                      </p>
                      <div>
                        <label className="block text-slate-600 dark:text-slate-300 mb-1.5 font-semibold">Email Verification Code</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          pattern="[0-9]{6}"
                          maxLength={6}
                          required
                          autoFocus
                          value={forgotProof}
                          onChange={(e) => setForgotProof(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          className="w-full text-center tracking-[0.45em] text-2xl font-mono font-bold px-3 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <button type="submit" disabled={isBusy || forgotProof.trim().length !== 6} className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold rounded-xl transition-colors">
                        {isBusy ? 'Verifying code...' : 'Verify OTP'}
                      </button>
                      <button type="button" disabled={isBusy} onClick={() => { setForgotStep('email'); setForgotProof(''); setForgotLookup(null); setForgotResetToken(''); setError(null); setSuccessMsg(null); }} className="w-full py-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
                        <ArrowLeft className="w-3.5 h-3.5 inline mr-1" /> Change email address
                      </button>
                    </form>
                  )}

                  {forgotStep === 'password' && (
                    <form onSubmit={handleResetPassword} className="space-y-4">
                      <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                        Email verified for <strong className="text-slate-800 dark:text-slate-200">{forgotLookup?.maskedEmail || forgotIdentifier}</strong>. Create your new password below.
                      </p>
                      <div>
                        <label className="block text-slate-600 dark:text-slate-300 mb-1.5 font-semibold">New Password</label>
                        <input type={showPassword ? 'text' : 'password'} required minLength={8} autoComplete="new-password" value={forgotNewPassword} onChange={(e) => setForgotNewPassword(e.target.value)} placeholder="At least 8 characters" className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl" />
                      </div>
                      <div>
                        <label className="block text-slate-600 dark:text-slate-300 mb-1.5 font-semibold">Confirm New Password</label>
                        <input type={showPassword ? 'text' : 'password'} required minLength={8} autoComplete="new-password" value={forgotConfirmPassword} onChange={(e) => setForgotConfirmPassword(e.target.value)} placeholder="Re-enter new password" className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl" />
                      </div>
                      <button type="submit" disabled={isBusy || !forgotResetToken} className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold rounded-xl transition-colors flex items-center justify-center gap-2">
                        <KeyRound className="w-4 h-4" />
                        <span>{isBusy ? 'Updating password...' : 'Save New Password'}</span>
                      </button>
                    </form>
                  )}

                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    Staff user? Your company Workspace Owner or Admin can also reset your password inside <strong>Users &amp; Staff</strong>.
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Branding */}
      <div className="text-center text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-500 space-y-1 relative z-10 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <p className="flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>Isolated Customer Ledgers · Shared Staff Access per Company · Salted Scrypt Auth</span>
        </p>
        <p>Razeen Smart Solution · RSS Core Ecosystem (Web &amp; Windows PC)</p>
      </div>
    </div>
  );
};
