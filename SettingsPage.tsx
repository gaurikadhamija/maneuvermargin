import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, UserPlus, Trash2, RotateCcw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatReadableError } from '../../firebase/config';
import { WorkspaceRole } from '../../firebase/types';
import { PageHeader } from '../ui';

export function SettingsPage() {
  const {
    user,
    profile,
    updateUserDisplayName,
    changeUserPassword,
    deleteUserAccount,
  } = useAuth();
  const {
    isDemo,
    resetDemoData,
    activeWorkspace,
    activeRole,
    updateWorkspace,
    members,
    inviteMember,
    updateMemberRole,
    removeMember,
    notify,
    requestConfirm,
  } = useWorkspace();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [newPassword, setNewPassword] = useState('');
  const [wsName, setWsName] = useState(activeWorkspace?.name || '');
  const [wsDesc, setWsDesc] = useState(activeWorkspace?.description || '');
  const [wsVis, setWsVis] = useState<'private' | 'shared'>(activeWorkspace?.visibility || 'private');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor');

  const isOwner = activeRole === 'owner';

  return (
    <div className="space-y-8 max-w-3xl">
      <PageHeader
        kicker="Settings"
        title="Workspace & Account Settings"
        description="Workspace details, your team and preferences."
      />

      {/* Active Workspace Settings */}
      {activeWorkspace && (
        <section className="mm-card p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-[#F4E9DD]">
            Active Workspace — {activeWorkspace.name}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-xs text-[#A47753]">Name</span>
              <input
                type="text"
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                disabled={!isOwner}
                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] disabled:opacity-60"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs text-[#A47753]">Visibility</span>
              <select
                value={wsVis}
                onChange={(e) => setWsVis(e.target.value as 'private' | 'shared')}
                disabled={!isOwner}
                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] disabled:opacity-60"
              >
                <option value="private">Private</option>
                <option value="shared">Shared</option>
              </select>
            </label>
            <label className="space-y-1.5 block md:col-span-2">
              <span className="text-xs text-[#A47753]">Description</span>
              <textarea
                rows={2}
                value={wsDesc}
                onChange={(e) => setWsDesc(e.target.value)}
                disabled={!isOwner}
                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] disabled:opacity-60"
              />
            </label>
          </div>
          {isOwner && (
            <button
              onClick={() => updateWorkspace(activeWorkspace.id, { name: wsName, description: wsDesc, visibility: wsVis })}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save Workspace Settings</span>
            </button>
          )}
        </section>
      )}

      {/* Team Members */}
      {activeWorkspace && (
        <section className="mm-card p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-[#F4E9DD]">
            Team Members ({members.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {members.map((m) => (
              <div key={m.id} className="mm-card mm-rise p-4 flex flex-wrap items-center gap-3 text-xs">
                <div className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center font-display font-semibold text-[#100F0E] bg-gradient-to-br from-[#EBC19C] to-[#A47753]">
                  {(m.displayName || '?').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[#F4E9DD] font-medium truncate">{m.displayName}</div>
                  <div className="text-[11px] text-[#A47753] truncate">{m.email || m.userId}</div>
                  {m.status === 'pending' && <div className="text-[10px] text-[#D99A65]">Invite pending</div>}
                </div>
                <div className="flex items-center gap-2">
                  {isOwner && !isDemo && m.role !== 'owner' ? (
                    <>
                      <select
                        value={m.role}
                        onChange={(e) => updateMemberRole(m.id, e.target.value as WorkspaceRole)}
                        className="bg-[#100F0E] border border-[#45352B] px-2 py-1 text-xs text-[#F4E9DD]"
                      >
                        <option value="editor">Editor</option>
                        <option value="viewer">Viewer</option>
                      </select>
                      <button
                        onClick={() => removeMember(m.id)}
                        className="p-1.5 text-[#A47753] hover:text-[#C75D4B] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <span className="capitalize px-2 py-0.5 border border-[#D99A65]/50 text-[#EBC19C] bg-[#D99A65]/10">{m.role}</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {!isDemo && isOwner && (
            <div className="pt-3 border-t border-[#45352B]/60 flex flex-col sm:flex-row gap-2.5">
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="colleague@domain.edu"
                className="flex-1 bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'editor' | 'viewer')}
                className="bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
              >
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                onClick={async () => {
                  if (!inviteEmail.includes('@')) {
                    notify('Enter a valid email address.', 'error');
                    return;
                  }
                  await inviteMember(inviteEmail, inviteRole);
                  setInviteEmail('');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-[#D99A65] text-xs text-[#EBC19C] cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Invite</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* Demo Storage Controls or Authenticated Profile */}
      {isDemo ? (
        <section className="mm-card p-6 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#F4E9DD]">
            Demo Mode Local Storage
          </h2>
          <p className="text-xs text-[#A47753] leading-relaxed">
            All changes made in Demo Mode are persisted locally inside your browser and do not modify
            production Firestore data.
          </p>
          <button
            onClick={() =>
              requestConfirm({
                title: 'Reset Demo Workspace?',
                description:
                  'Restores Campus Road Safety Study back to its initial sample projects, scenarios, and solver runs.',
                confirmLabel: 'Reset Data',
                onConfirm: () => resetDemoData(),
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 border border-[#D99A65] text-xs text-[#EBC19C] hover:bg-[#27221E] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Campus Demo Data</span>
          </button>
        </section>
      ) : (
        user && (
          <>
            <section className="mm-card p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-[#F4E9DD]">
                User Profile ({user.email})
              </h2>
              <label className="block space-y-1.5">
                <span className="text-xs text-[#A47753]">Display name</span>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                />
              </label>
              <button
                onClick={async () => {
                  try {
                    await updateUserDisplayName(displayName);
                    notify('Display name updated.');
                  } catch (err) {
                    notify(formatReadableError(err), 'error');
                  }
                }}
                className="px-4 py-2 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold cursor-pointer"
              >
                Save Profile
              </button>
            </section>

            <section className="mm-card p-6 space-y-3">
              <h2 className="font-display text-base font-semibold text-[#F4E9DD]">
                Security &amp; Account
              </h2>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  className="flex-1 bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                />
                <button
                  onClick={async () => {
                    if (newPassword.length < 6) {
                      notify('Password must be at least 6 characters.', 'error');
                      return;
                    }
                    try {
                      await changeUserPassword(newPassword);
                      setNewPassword('');
                      notify('Password updated.');
                    } catch (err) {
                      notify(formatReadableError(err), 'error');
                    }
                  }}
                  className="px-4 py-2 border border-[#45352B] text-xs text-[#EBC19C] cursor-pointer"
                >
                  Update Password
                </button>
              </div>
              <div className="pt-3 border-t border-[#45352B]/60">
                <button
                  onClick={() =>
                    requestConfirm({
                      title: 'Delete your account?',
                      description:
                        'Permanently deletes your Firebase Authentication account and profile record.',
                      confirmLabel: 'Delete Account',
                      danger: true,
                      onConfirm: async () => {
                        try {
                          await deleteUserAccount();
                          navigate('/');
                        } catch (err) {
                          notify(formatReadableError(err), 'error');
                        }
                      },
                    })
                  }
                  className="px-4 py-2 border border-[#C75D4B] text-xs text-[#C75D4B] cursor-pointer"
                >
                  Delete Account
                </button>
              </div>
            </section>
          </>
        )
      )}
    </div>
  );
}
