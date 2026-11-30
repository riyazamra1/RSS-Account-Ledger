import React, { useState } from 'react';
import {
  UserAccount,
  getStoredUsers,
  saveUsers,
  setCurrentUser,
  hashPassword,
  hasPassword,
  verifyUserPassword,
  updateUserPassword,
} from '../utils/authStore';
import {
  UserPlus,
  CheckCircle,
  Lock,
  Unlock,
  KeyRound,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowLeft,
} from 'lucide-react';
import { RSSLogo } from './RSSLogo';

interface LoginModalProps {
  isOpen: boolean;
  currentUser: UserAccount | null;
  onLogin: (user: UserAccount) => void;
  onUserCreated?: (user: UserAccount) => void;
  onPasswordUpdated?: (user: UserAccount) => void;
  onClose: () => void;
  currency: string;
}

type ModalMode = 'list' | 'register' | 'verify' | 'set_password';

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  currentUser,
  onLogin,
  onUserCreated,
  onPasswordUpdated,
  onClose,
}) => {
  const [mode, setMode] = useState<ModalMode>('list');
  const [targetUser, setTargetUser] = useState<UserAccount | null>(null);

  // Register fields
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'Admin' | 'Manager' | 'Accountant'>('Accountant');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Verify / Change password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const users = getStoredUsers();

  const resetForms = () => {
    setUsername('');
    setFullName('');
    setPassword('');
    setConfirmPassword('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setLoginPassword('');
    setShowPassword(false);
    setError(null);
    setSuccessMsg(null);
    setIsBusy(false);
  };

  const handleClose = () => {
    resetForms();
    setMode('list');
    setTargetUser(null);
    onClose();
  };

  const handleSelectUser = (user: UserAccount) => {
    setError(null);
    setSuccessMsg(null);
    if (currentUser?.id === user.id) {
      handleClose();
      return;
    }
    if (hasPassword(user)) {
      setTargetUser(user);
      setLoginPassword('');
      setShowPassword(false);
      setMode('verify');
      return;
    }
    setCurrentUser(user);
    onLogin(user);
    handleClose();
  };

  const handleVerifyLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUser) return;
    if (!loginPassword) {
      setError('Please enter your password to sign in.');
      return;
    }
    setIsBusy(true);
    setError(null);
    try {
      const ok = await verifyUserPassword(targetUser, loginPassword);
      if (!ok) {
        setError('Incorrect password. Please try again.');
        setIsBusy(false);
        return;
      }
      setCurrentUser(targetUser);
      onLogin(targetUser);
      handleClose();
    } catch {
      setError('Unable to verify password. Please try again.');
      setIsBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !fullName.trim()) {
      setError('Please enter both Full Name and Username.');
      return;
    }
    const cleanUsername = username.trim().toLowerCase().replace(/\s+/g, '_');
    const exists = users.some((u) => u.username.toLowerCase() === cleanUsername);
    if (exists) {
      setError('Username already exists. Please choose a different username.');
      return;
    }
    if (password.length < 4) {
      setError('Password must be at least 4 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }

    setIsBusy(true);
    try {
      const { hash, salt } = await hashPassword(password);
      const newUser: UserAccount = {
        id: `usr-${Date.now()}`,
        username: cleanUsername,
        fullName: fullName.trim(),
        role,
        createdAt: new Date().toISOString(),
        passwordHash: hash,
        passwordSalt: salt,
        passwordUpdatedAt: new Date().toISOString(),
      };

      const updated = [...users, newUser];
      saveUsers(updated);
      setCurrentUser(newUser);
      onUserCreated?.(newUser);
      onLogin(newUser);
      handleClose();
    } catch {
      setError('Failed to create user account. Please try again.');
      setIsBusy(false);
    }
  };

  const handleOpenPasswordSetup = (user: UserAccount, e: React.MouseEvent) => {
    e.stopPropagation();
    resetForms();
    setTargetUser(user);
    setMode('set_password');
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUser) return;
    setError(null);

    if (hasPassword(targetUser)) {
      if (!currentPassword) {
        setError('Please enter the current password first.');
        return;
      }
      setIsBusy(true);
      const ok = await verifyUserPassword(targetUser, currentPassword);
      if (!ok) {
        setError('Current password is incorrect.');
        setIsBusy(false);
        return;
      }
    }

    if (newPassword.length < 4) {
      setError('New password must be at least 4 characters long.');
      setIsBusy(false);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      setIsBusy(false);
      return;
    }

    setIsBusy(true);
    try {
      const updated = await updateUserPassword(targetUser.id, newPassword);
      if (updated) {
        onPasswordUpdated?.(updated);
        if (currentUser?.id === updated.id) {
          onLogin(updated);
        }
        resetForms();
        setMode('list');
        setTargetUser(null);
        setSuccessMsg(`Password updated securely for ${updated.fullName} (@${updated.username}).`);
      } else {
        setError('User profile not found.');
        setIsBusy(false);
      }
    } catch {
      setError('Failed to save password. Please try again.');
      setIsBusy(false);
    }
  };

  const headerTitle =
    mode === 'register'
      ? 'Create New User & Password'
      : mode === 'verify'
      ? `Sign In — ${targetUser?.fullName || ''}`
      : mode === 'set_password'
      ? `${hasPassword(targetUser) ? 'Change' : 'Set'} Password — ${targetUser?.fullName || ''}`
      : 'RSS Account Ledger — Users & Passwords';

  const headerSubtitle =
    mode === 'register'
      ? 'Every activity by this operator will be saved in audit history'
      : mode === 'verify'
      ? 'Enter password to switch active ledger operator'
      : mode === 'set_password'
      ? 'Passwords are salted & hashed locally — never stored in plain text'
      : 'Switch users, create accounts, or set/change passwords';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-md w-full p-6 space-y-5 animate-scale-in">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <RSSLogo size={40} className="shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {headerTitle}
              </h2>
              <p className="text-xs text-slate-500 truncate">{headerSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm font-semibold px-1.5 py-1"
            aria-label="Close user dialog"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs rounded-lg border border-rose-200 dark:border-rose-800">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs rounded-lg border border-emerald-200 dark:border-emerald-800 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Mode 1: Existing Users List */}
        {mode === 'list' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Offline User Profiles ({users.length})
              </label>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                {users.map((user) => {
                  const isCurrent = currentUser?.id === user.id;
                  const protectedUser = hasPassword(user);
                  return (
                    <div
                      key={user.id}
                      onClick={() => handleSelectUser(user)}
                      className={`p-3 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isCurrent
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold flex items-center justify-center text-xs shrink-0">
                          {user.fullName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 text-xs flex items-center gap-1.5 flex-wrap">
                            <span className="truncate">{user.fullName}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-normal">
                              {user.role}
                            </span>
                            {protectedUser ? (
                              <span
                                className="inline-flex items-center gap-0.5 text-[10px] text-emerald-700 dark:text-emerald-400"
                                title="Password protected"
                              >
                                <Lock className="w-3 h-3" />
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-0.5 text-[10px] text-amber-600 dark:text-amber-400"
                                title="No password set yet"
                              >
                                <Unlock className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            @{user.username} · {protectedUser ? 'Password set' : 'No password set'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => handleOpenPasswordSetup(user, e)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 rounded-md transition-colors whitespace-nowrap"
                          title={protectedUser ? 'Change password' : 'Set password'}
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>{protectedUser ? 'Change' : 'Set Pass'}</span>
                        </button>

                        {isCurrent ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            <CheckCircle className="w-4 h-4" />
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            Login →
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500">Add a new staff or admin login?</span>
              <button
                type="button"
                onClick={() => {
                  resetForms();
                  setMode('register');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Create New User</span>
              </button>
            </div>
          </div>
        )}

        {/* Mode 2: Verify Password on Login */}
        {mode === 'verify' && targetUser && (
          <form onSubmit={handleVerifyLogin} className="space-y-4">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-sm shrink-0">
                {targetUser.fullName.charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {targetUser.fullName} ({targetUser.role})
                </div>
                <div className="text-[11px] text-slate-500">@{targetUser.username}</div>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                Enter Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter operator password"
                  autoFocus
                  required
                  className="w-full px-3 py-2 pr-9 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  resetForms();
                  setTargetUser(null);
                  setMode('list');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isBusy ? 'Verifying...' : 'Sign In'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Mode 3: Set or Change Password for Existing User */}
        {mode === 'set_password' && targetUser && (
          <form onSubmit={handleSavePassword} className="space-y-3.5">
            {hasPassword(targetUser) && (
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Current Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  required
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                New Password (min 4 characters)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  minLength={4}
                  required
                  className="w-full px-3 py-2 pr-9 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                Confirm New Password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Re-enter new password"
                minLength={4}
                required
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="pt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  resetForms();
                  setTargetUser(null);
                  setMode('list');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{isBusy ? 'Saving...' : 'Save Password'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Mode 4: Create New User with Password */}
        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3.5">
            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Rajesh Kumar"
                required
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Username / Login ID
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. rajesh_acc"
                  required
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  User Role
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'Admin' | 'Manager' | 'Accountant')}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="Admin">Admin</option>
                  <option value="Manager">Manager</option>
                  <option value="Accountant">Accountant</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Password (min 4 chars)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Set password"
                    minLength={4}
                    required
                    className="w-full px-3 py-2 pr-8 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Confirm Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  minLength={4}
                  required
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  resetForms();
                  setMode('list');
                }}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                Back to List
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{isBusy ? 'Creating...' : 'Create & Login'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
