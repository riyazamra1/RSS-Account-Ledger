import React, { useState, useEffect, useRef } from 'react';
import {
  UserAccount,
  rssCoreLogin,
  rssCoreCreateStaffUser,
  rssCoreUpdateStaffPassword,
  rssCoreDeleteStaffUser,
  rssCoreUpdateProfile,
  rssCoreFetchStaffUsers,
} from '../utils/authStore';
import { DEFAULT_APP_LOGO_URL, RSSLogo } from './RSSLogo';
import {
  UserPlus,
  CheckCircle,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowLeft,
  Trash2,
  LogOut,
  Users,
  UserCog,
  Mail,
  Upload,
  RotateCcw,
  Copy,
  Check,
  Crown,
} from 'lucide-react';

interface LoginModalProps {
  isOpen: boolean;
  currentUser: UserAccount | null;
  users: UserAccount[];
  onLogin: (user: UserAccount) => void;
  onUserCreated?: (user: UserAccount) => void;
  onPasswordUpdated?: (user: UserAccount) => void;
  onProfileUpdated?: (user: UserAccount) => void;
  onUserDeleted?: (deletedUser: UserAccount) => void;
  onLogout?: () => void;
  onClose: () => void;
  currency: string;
}

type ModalMode = 'list' | 'register' | 'verify' | 'set_password' | 'profile';

const resizeProfileImage = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '');
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png', 0.92));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      } else {
        reject(new Error('Invalid image payload'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  currentUser,
  users,
  onLogin,
  onUserCreated,
  onPasswordUpdated,
  onProfileUpdated,
  onUserDeleted,
  onLogout,
  onClose,
}) => {
  const [mode, setMode] = useState<ModalMode>('list');
  const [localUsers, setLocalUsers] = useState<UserAccount[]>(users);
  const [targetUser, setTargetUser] = useState<UserAccount | null>(null);

  // Create Staff state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<'Admin' | 'Manager' | 'Accountant'>('Accountant');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [createdStaffKey, setCreatedStaffKey] = useState<{
    user: UserAccount;
    recoveryKey: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  // Verify / Change Password state
  const [loginPassword, setLoginPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // My Profile state
  const [profFullName, setProfFullName] = useState('');
  const [profEmail, setProfEmail] = useState('');
  const [profImageUrl, setProfImageUrl] = useState(DEFAULT_APP_LOGO_URL);
  const [profSecurityQuestion, setProfSecurityQuestion] = useState('');
  const [profSecurityAnswer, setProfSecurityAnswer] = useState('');
  const [regenKeyResult, setRegenKeyResult] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Delete staff inline confirmation
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserAccount | null>(null);

  const [showPassword, setShowPassword] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setLocalUsers(users);
  }, [users]);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setSuccessMsg(null);
      setCreatedStaffKey(null);
      setConfirmDeleteUser(null);
      setRegenKeyResult(null);
      void rssCoreFetchStaffUsers().then((list) => {
        if (list.length > 0) setLocalUsers(list);
      });
      if (currentUser) {
        setProfFullName(currentUser.fullName);
        setProfEmail(currentUser.email);
        setProfImageUrl(currentUser.profileImageUrl || DEFAULT_APP_LOGO_URL);
        setProfSecurityQuestion(currentUser.securityQuestion || '');
        setProfSecurityAnswer('');
      }
    }
  }, [isOpen, currentUser]);

  if (!isOpen || !currentUser) return null;

  const canManageStaff =
    Boolean(currentUser.isWorkspaceOwner) ||
    currentUser.role === 'Admin' ||
    currentUser.role === 'Manager';
  const canResetOthersOrDelete =
    Boolean(currentUser.isWorkspaceOwner) || currentUser.role === 'Admin';

  const resetForms = () => {
    setFullName('');
    setEmail('');
    setUsername('');
    setPassword('');
    setConfirmPassword('');
    setLoginPassword('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setShowPassword(false);
    setError(null);
    setSuccessMsg(null);
    setIsBusy(false);
    setConfirmDeleteUser(null);
  };

  const handleClose = () => {
    resetForms();
    setMode('list');
    setTargetUser(null);
    setCreatedStaffKey(null);
    onClose();
  };

  const handleSelectUser = (user: UserAccount) => {
    setError(null);
    setSuccessMsg(null);
    if (currentUser.id === user.id) {
      handleClose();
      return;
    }
    setTargetUser(user);
    setLoginPassword('');
    setShowPassword(false);
    setMode('verify');
  };

  const handleVerifyLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUser) return;
    if (!loginPassword) {
      setError('Please enter password to switch operator.');
      return;
    }
    setIsBusy(true);
    setError(null);
    try {
      const result = await rssCoreLogin(targetUser.username, loginPassword);
      if (result.requiresDeviceVerification) {
        throw new Error('This Admin account needs a new-device verification code. Sign out and use the main Sign In screen to verify this device.');
      }
      if (!result.user) {
        throw new Error(
          'This account has access to multiple company ledgers. Sign out and sign in again to choose the company.'
        );
      }
      onLogin(result.user);
      handleClose();
    } catch (err: any) {
      setError(err?.message || 'Incorrect password.');
      setIsBusy(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!fullName.trim() || !email.trim() || !username.trim()) {
      setError('Please fill in Full Name, Email Address, and Username.');
      return;
    }
    if (password.length < 4) {
      setError('Password must be at least 4 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsBusy(true);
    try {
      const { user: created, recoveryKey } = await rssCoreCreateStaffUser({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        username: username.trim(),
        role,
        password,
      });
      setLocalUsers((prev) => [...prev.filter((u) => u.id !== created.id), created]);
      onUserCreated?.(created);
      setCreatedStaffKey({ user: created, recoveryKey });
      setSuccessMsg(
        `Staff user ${created.fullName} added to your shared workspace! They will see all same company data.`
      );
      setFullName('');
      setEmail('');
      setUsername('');
      setPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setError(err?.message || 'Unable to create staff account.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUser) return;
    setError(null);

    const isSelf = targetUser.id === currentUser.id;
    if (isSelf && !currentPassword) {
      setError('Enter your current password first.');
      return;
    }
    if (newPassword.length < 4) {
      setError('New password must be at least 4 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }

    setIsBusy(true);
    try {
      const updated = await rssCoreUpdateStaffPassword(targetUser.id, {
        currentPassword: isSelf ? currentPassword : undefined,
        newPassword,
      });
      setLocalUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      onPasswordUpdated?.(updated);
      resetForms();
      setMode('list');
      setTargetUser(null);
      setSuccessMsg(`Password updated securely for ${updated.fullName}.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to update password.');
      setIsBusy(false);
    }
  };

  const handleDeleteStaff = async (user: UserAccount) => {
    setIsBusy(true);
    setError(null);
    try {
      await rssCoreDeleteStaffUser(user.id);
      setLocalUsers((prev) => prev.filter((u) => u.id !== user.id));
      setConfirmDeleteUser(null);
      onUserDeleted?.(user);
      setSuccessMsg(`Removed staff user ${user.fullName} (@${user.username}).`);
    } catch (err: any) {
      setError(err?.message || 'Failed to remove staff user.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      const res = await rssCoreUpdateProfile({
        fullName: profFullName.trim(),
        email: profEmail.trim().toLowerCase(),
        profileImageUrl: profImageUrl,
        ...(profSecurityQuestion.trim() && profSecurityAnswer.trim()
          ? {
              securityQuestion: profSecurityQuestion.trim(),
              securityAnswer: profSecurityAnswer.trim(),
            }
          : {}),
      });
      setLocalUsers((prev) => prev.map((u) => (u.id === res.user.id ? res.user : u)));
      onProfileUpdated?.(res.user);
      setProfSecurityAnswer('');
      setSuccessMsg('Profile & RSS Core account details updated.');
    } catch (err: any) {
      setError(err?.message || 'Unable to update profile.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRegenerateRecoveryKey = async () => {
    setError(null);
    setIsBusy(true);
    try {
      const res = await rssCoreUpdateProfile({ regenerateRecoveryKey: true });
      if (res.recoveryKey) {
        setRegenKeyResult(res.recoveryKey);
        setSuccessMsg('Generated a new RSS Core Recovery Key. Save it securely.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to regenerate recovery key.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyKey = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <RSSLogo size={38} className="shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                Workspace Team &amp; My Account
              </h2>
              <p className="text-xs text-slate-500 truncate">
                All staff in this workspace share the exact same customer ledger data
              </p>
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

        {/* Navigation Tabs */}
        {(mode === 'list' || mode === 'register' || mode === 'profile') && (
          <div className="px-6 pt-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 bg-slate-50/70 dark:bg-slate-950/30 shrink-0">
            <button
              type="button"
              onClick={() => {
                resetForms();
                setCreatedStaffKey(null);
                setMode('list');
              }}
              className={`px-3 py-2 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap ${
                mode === 'list'
                  ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Staff Users ({localUsers.length})</span>
            </button>

            {canManageStaff && (
              <button
                type="button"
                onClick={() => {
                  resetForms();
                  setCreatedStaffKey(null);
                  setMode('register');
                }}
                className={`px-3 py-2 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap ${
                  mode === 'register'
                    ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Staff</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                resetForms();
                setMode('profile');
              }}
              className={`px-3 py-2 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap ${
                mode === 'profile'
                  ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <UserCog className="w-3.5 h-3.5" />
              <span>My Profile &amp; Recovery</span>
            </button>
          </div>
        )}

        <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
          {error && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 rounded-lg border border-rose-200 dark:border-rose-800">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-lg border border-emerald-200 dark:border-emerald-800 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* MODE 1: STAFF LIST */}
          {mode === 'list' && (
            <div className="space-y-4">
              {confirmDeleteUser && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 space-y-2">
                  <div className="font-semibold text-rose-800 dark:text-rose-200">
                    Remove staff account &ldquo;{confirmDeleteUser.fullName}&rdquo; (@{confirmDeleteUser.username})?
                  </div>
                  <p className="text-[11px] text-rose-700 dark:text-rose-300">
                    This staff member will no longer be able to sign into your workspace. All ledger entries stay preserved.
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteUser(null)}
                      className="px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 rounded"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeleteStaff(confirmDeleteUser)}
                      className="px-3 py-1 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded"
                    >
                      Confirm Remove
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                {localUsers.map((user) => {
                  const isCurrent = currentUser.id === user.id;
                  const canChangeThisPass = isCurrent || canResetOthersOrDelete;
                  const canRemoveThisUser =
                    canResetOthersOrDelete && !isCurrent && !user.isWorkspaceOwner;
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
                        <img
                          src={user.profileImageUrl || DEFAULT_APP_LOGO_URL}
                          alt={user.fullName}
                          className="w-9 h-9 rounded-full object-contain bg-white border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                            <span className="truncate">{user.fullName}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-normal">
                              {user.role}
                            </span>
                            {user.isWorkspaceOwner && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 font-semibold">
                                <Crown className="w-2.5 h-2.5" />
                                Owner
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            @{user.username} · {user.email}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {canChangeThisPass && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              resetForms();
                              setTargetUser(user);
                              setMode('set_password');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 rounded-md"
                            title={isCurrent ? 'Change my password' : 'Reset staff password'}
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>{isCurrent ? 'Change Pass' : 'Reset Pass'}</span>
                          </button>
                        )}

                        {canRemoveThisUser && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteUser(user);
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                            title="Remove staff member"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {isCurrent ? (
                          <span className="inline-flex items-center text-emerald-600 dark:text-emerald-400">
                            <CheckCircle className="w-4 h-4" />
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            Switch →
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                {onLogout && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onLogout();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 rounded-lg border border-rose-200 dark:border-rose-800"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out / Lock Ledger</span>
                  </button>
                )}

                {canManageStaff && (
                  <button
                    type="button"
                    onClick={() => {
                      resetForms();
                      setCreatedStaffKey(null);
                      setMode('register');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg ml-auto"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add Staff User</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* MODE 2: VERIFY SWITCH OPERATOR */}
          {mode === 'verify' && targetUser && (
            <form onSubmit={handleVerifyLogin} className="space-y-4">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-3">
                <img
                  src={targetUser.profileImageUrl || DEFAULT_APP_LOGO_URL}
                  alt={targetUser.fullName}
                  className="w-10 h-10 rounded-full object-contain bg-white border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <div>
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    {targetUser.fullName} ({targetUser.role})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    @{targetUser.username} · {targetUser.email}
                  </div>
                </div>
              </div>

              <div>
                <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Enter Password for @{targetUser.username}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter operator password"
                    autoFocus
                    required
                    className="w-full px-3 py-2 pr-9 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    resetForms();
                    setTargetUser(null);
                    setMode('list');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-4 py-1.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{isBusy ? 'Verifying...' : 'Switch Operator'}</span>
                </button>
              </div>
            </form>
          )}

          {/* MODE 3: SET / RESET PASSWORD */}
          {mode === 'set_password' && targetUser && (
            <form onSubmit={handleSavePassword} className="space-y-3.5">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px]">
                Updating password for <strong>{targetUser.fullName}</strong> (@{targetUser.username})
              </div>

              {targetUser.id === currentUser.id && (
                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Current Password
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    required
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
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
                    className="w-full px-3 py-2 pr-9 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Confirm New Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  minLength={4}
                  required
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    resetForms();
                    setTargetUser(null);
                    setMode('list');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-4 py-1.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{isBusy ? 'Saving...' : 'Save Password'}</span>
                </button>
              </div>
            </form>
          )}

          {/* MODE 4: ADD STAFF USER IN SAME TENANT */}
          {mode === 'register' && (
            <div className="space-y-4">
              {createdStaffKey && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
                  <div className="font-bold text-amber-900 dark:text-amber-300">
                    Recovery Key for {createdStaffKey.user.fullName}
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-950 border border-amber-300 dark:border-amber-700 rounded-lg px-3 py-2 font-mono font-bold">
                    <span className="select-all">{createdStaffKey.recoveryKey || 'Recovery key was not returned. Ask an Admin to regenerate it.'}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyKey(createdStaffKey.recoveryKey)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-sans bg-slate-100 dark:bg-slate-800 rounded"
                    >
                      {copiedKey ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleCreateStaff} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                      Staff Full Name *
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Rajesh Kumar"
                      required
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                      Email (RSS Core) *
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="staff@company.com"
                        required
                        className="w-full px-3 py-2 pl-8 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                      <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                      Username *
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. rajesh_acc"
                      required
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                      Role
                    </label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as 'Admin' | 'Manager' | 'Accountant')}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="Admin">Admin</option>
                      <option value="Manager">Manager</option>
                      <option value="Accountant">Accountant</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                      Password (min 4) *
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Set password"
                        minLength={4}
                        required
                        className="w-full px-3 py-2 pr-8 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                      Confirm Password *
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      minLength={4}
                      required
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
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
                    className="px-3 py-1.5 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                  >
                    Back to Team
                  </button>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="px-4 py-1.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{isBusy ? 'Creating...' : 'Add Staff Account'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* MODE 5: MY PROFILE & RECOVERY */}
          {mode === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Profile Avatar with Default App Logo & Custom Upload */}
              <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <img
                  src={profImageUrl || DEFAULT_APP_LOGO_URL}
                  alt={profFullName}
                  className="w-14 h-14 rounded-xl object-contain bg-white border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
                />
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    Profile Photo
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await resizeProfileImage(file);
                          setProfImageUrl(dataUrl);
                        } catch {
                          setError('Unable to process selected image.');
                        }
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md hover:border-emerald-500"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Upload Photo</span>
                    </button>
                    {profImageUrl !== DEFAULT_APP_LOGO_URL && (
                      <button
                        type="button"
                        onClick={() => setProfImageUrl(DEFAULT_APP_LOGO_URL)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset to Default Logo</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={profFullName}
                    onChange={(e) => setProfFullName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Email (RSS Core)
                  </label>
                  <input
                    type="email"
                    required
                    value={profEmail}
                    onChange={(e) => setProfEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-200 text-[11px]">
                  Update Forgot Password Security Question (optional)
                </label>
                <input
                  type="text"
                  value={profSecurityQuestion}
                  onChange={(e) => setProfSecurityQuestion(e.target.value)}
                  placeholder="Security Question"
                  className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="text"
                  value={profSecurityAnswer}
                  onChange={(e) => setProfSecurityAnswer(e.target.value)}
                  placeholder="Enter new secret answer (leave blank to keep existing)"
                  className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              {regenKeyResult && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 flex items-center justify-between gap-2 font-mono font-bold">
                  <span className="select-all">{regenKeyResult}</span>
                  <button
                    type="button"
                    onClick={() => handleCopyKey(regenKeyResult)}
                    className="px-2 py-1 text-[11px] font-sans bg-white dark:bg-slate-900 border border-amber-300 rounded"
                  >
                    {copiedKey ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                {Boolean(currentUser.isWorkspaceOwner || currentUser.role === 'Admin') && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleRegenerateRecoveryKey}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 rounded-lg"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Regenerate Recovery Key</span>
                </button>
                )}

                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-4 py-1.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg"
                >
                  {isBusy ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
