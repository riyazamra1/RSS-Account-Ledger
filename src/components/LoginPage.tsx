import React, { useState } from 'react';
import {
  UserAccount,
  getStoredUsers,
  saveUsers,
  hashPassword,
  verifyUserPassword,
  hasPassword,
} from '../utils/authStore';
import { RSSLogo } from './RSSLogo';
import {
  Lock,
  User,
  UserPlus,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Eye,
  EyeOff,
  Building2,
  Sparkles,
} from 'lucide-react';

interface LoginPageProps {
  onLoginSuccess: (user: UserAccount) => void;
  currency: string;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [users, setUsers] = useState<UserAccount[]>(() => getStoredUsers());

  // Login form state
  const [loginUser, setLoginUser] = useState<UserAccount | null>(users[0] || null);
  const [loginPassword, setLoginPassword] = useState('');
  const [manualUsername, setManualUsername] = useState('');
  const [manualLoginPassword, setManualLoginPassword] = useState('');
  const [useManualLogin, setUseManualLogin] = useState(false);

  // Register form state
  const [regFullName, setRegFullName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regRole, setRegRole] = useState<'Admin' | 'Manager' | 'Accountant'>('Accountant');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsBusy(true);

    try {
      let target: UserAccount | undefined;
      let pwd = '';

      if (useManualLogin) {
        const clean = manualUsername.trim().toLowerCase();
        target = users.find((u) => u.username.toLowerCase() === clean);
        pwd = manualLoginPassword;
        if (!target) {
          setError(`User "@${clean}" not found. Please check username or create an account.`);
          setIsBusy(false);
          return;
        }
      } else {
        target = loginUser || users[0];
        pwd = loginPassword;
      }

      if (!target) {
        setError('Please select or enter a valid user account.');
        setIsBusy(false);
        return;
      }

      if (hasPassword(target)) {
        if (!pwd) {
          setError('Please enter your password to sign in.');
          setIsBusy(false);
          return;
        }
        const ok = await verifyUserPassword(target, pwd);
        if (!ok) {
          setError('Incorrect password. Please try again.');
          setIsBusy(false);
          return;
        }
      }

      setSuccessMsg(`Welcome back, ${target.fullName}! Loading your isolated ledger...`);
      setTimeout(() => {
        onLoginSuccess(target);
      }, 500);
    } catch {
      setError('Sign in failed. Please check credentials and try again.');
      setIsBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!regFullName.trim() || !regUsername.trim()) {
      setError('Please fill in both Full Name and Username.');
      return;
    }

    const cleanUsername = regUsername.trim().toLowerCase().replace(/\s+/g, '_');
    const existing = users.some((u) => u.username.toLowerCase() === cleanUsername);
    if (existing) {
      setError(`Username "@${cleanUsername}" is already taken. Choose another.`);
      return;
    }

    if (regPassword.length < 4) {
      setError('Password must be at least 4 characters long.');
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }

    setIsBusy(true);
    try {
      const { hash, salt } = await hashPassword(regPassword);
      const newUser: UserAccount = {
        id: `usr-${Date.now()}`,
        username: cleanUsername,
        fullName: regFullName.trim(),
        role: regRole,
        createdAt: new Date().toISOString(),
        passwordHash: hash,
        passwordSalt: salt,
        passwordUpdatedAt: new Date().toISOString(),
      };

      const updatedUsers = [...users, newUser];
      saveUsers(updatedUsers);
      setUsers(updatedUsers);

      setSuccessMsg(`Account created successfully for ${newUser.fullName}! Initializing isolated workspace...`);
      setTimeout(() => {
        onLoginSuccess(newUser);
      }, 700);
    } catch {
      setError('Registration failed. Please try again.');
      setIsBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center p-4 sm:p-6 relative overflow-hidden">
      {/* Background ambient glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-emerald-600/10 blur-[140px] rounded-full pointer-events-none"></div>

      <div className="w-full max-w-md relative z-10 space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-emerald-600 flex items-center justify-center mx-auto shadow-xl shadow-emerald-900/40 text-white">
            <RSSLogo size={36} className="text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">
              RSS Account Ledger
            </h1>
            <p className="text-xs text-slate-400 mt-1 flex items-center justify-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>Isolated Core Ecosystem &amp; Enterprise Ledger</span>
            </p>
          </div>
        </div>

        {/* Auth Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          {/* Tab Switcher */}
          <div className="grid grid-cols-2 border-b border-slate-800 bg-slate-900/50 p-1.5 gap-1">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
                setSuccessMsg(null);
              }}
              className={`py-2.5 text-xs font-bold rounded-xl transition-all ${
                tab === 'login'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
                setSuccessMsg(null);
              }}
              className={`py-2.5 text-xs font-bold rounded-xl transition-all ${
                tab === 'register'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              Create Account
            </button>
          </div>

          <div className="p-6 space-y-5">
            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {error}
              </div>
            )}

            {successMsg && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {tab === 'login' ? (
              <form onSubmit={handleSignIn} className="space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-300">Select User Profile</label>
                  <button
                    type="button"
                    onClick={() => setUseManualLogin((prev) => !prev)}
                    className="text-emerald-400 hover:underline text-[11px]"
                  >
                    {useManualLogin ? 'Pick from profiles list' : 'Sign in by username'}
                  </button>
                </div>

                {!useManualLogin ? (
                  <div className="space-y-2">
                    <select
                      value={loginUser?.id || ''}
                      onChange={(e) => {
                        const found = users.find((u) => u.id === e.target.value);
                        if (found) setLoginUser(found);
                      }}
                      className="w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                    >
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} (@{u.username}) — {u.role}
                        </option>
                      ))}
                    </select>

                    {loginUser && hasPassword(loginUser) && (
                      <div className="space-y-1">
                        <label className="block text-slate-400">Password for @{loginUser.username}</label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder="Enter account password..."
                            autoComplete="current-password"
                            className="w-full px-3.5 py-2.5 pl-9 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-slate-400 mb-1">Username</label>
                      <div className="relative">
                        <input
                          type="text"
                          value={manualUsername}
                          onChange={(e) => setManualUsername(e.target.value)}
                          placeholder="e.g. admin or riyaz"
                          autoComplete="username"
                          className="w-full px-3.5 py-2.5 pl-9 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Password</label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={manualLoginPassword}
                          onChange={(e) => setManualLoginPassword(e.target.value)}
                          placeholder="Enter password..."
                          autoComplete="current-password"
                          className="w-full px-3.5 py-2.5 pl-9 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-lg shadow-emerald-900/50 transition-colors flex items-center justify-center gap-2 mt-2"
                >
                  <span>{isBusy ? 'Authenticating...' : 'Sign In to Workspace'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-4 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Full Name / Business Name</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={regFullName}
                      onChange={(e) => setRegFullName(e.target.value)}
                      placeholder="e.g. Riyaz Zamra or I & J Distributors"
                      autoComplete="name"
                      className="w-full px-3.5 py-2.5 pl-9 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Username</label>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        value={regUsername}
                        onChange={(e) => setRegUsername(e.target.value)}
                        placeholder="e.g. riyaz_admin"
                        autoComplete="username"
                        className="w-full px-3.5 py-2.5 pl-9 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Role</label>
                    <select
                      value={regRole}
                      onChange={(e) => setRegRole(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                    >
                      <option value="Admin">Admin</option>
                      <option value="Manager">Manager</option>
                      <option value="Accountant">Accountant</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Password (min 4 chars)</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Create secure password..."
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2.5 pl-9 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Confirm Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Confirm secure password..."
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2.5 pl-9 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-lg shadow-emerald-900/50 transition-colors flex items-center justify-center gap-2 mt-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{isBusy ? 'Creating Account...' : 'Register & Create Isolated Workspace'}</span>
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Footer Guarantee */}
        <div className="text-center text-[11px] text-slate-500 space-y-1">
          <p className="flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>PBKDF2-SHA256 Salted Encryption · 100% Data Isolation</span>
          </p>
          <p>RSS Core Ecosystem v2.0 · Offline &amp; Desktop Ready</p>
        </div>
      </div>
    </div>
  );
};
