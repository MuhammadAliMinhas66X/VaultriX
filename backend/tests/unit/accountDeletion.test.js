import { describe, it, expect, vi, beforeEach } from 'vitest';

const calls = [];
const track = (name, result) => vi.fn(async (...args) => { calls.push([name, ...args]); return result; });

vi.mock('../../src/models/User.js', () => ({ default: { deleteOne: (...a) => track('User.deleteOne')(...a) } }));
vi.mock('../../src/models/Session.js', () => ({ default: { deleteMany: (...a) => track('Session.deleteMany')(...a) } }));
vi.mock('../../src/models/PasswordReset.js', () => ({ default: { deleteMany: (...a) => track('PasswordReset.deleteMany')(...a) } }));
vi.mock('../../src/models/PendingEmailChange.js', () => ({ default: { deleteMany: (...a) => track('PendingEmailChange.deleteMany')(...a) } }));
vi.mock('../../src/models/PendingDeviceLogin.js', () => ({ default: { deleteMany: (...a) => track('PendingDeviceLogin.deleteMany')(...a) } }));
vi.mock('../../src/models/PendingAccountDeletion.js', () => ({ default: { deleteMany: (...a) => track('PendingAccountDeletion.deleteMany')(...a) } }));
vi.mock('../../src/middleware/upload.js', () => ({ AVATAR_DIR: '/tmp/avatars' }));
vi.mock('../../src/config/cloudinary.js', () => ({ isImageStorageReady: () => true }));
vi.mock('../../src/services/imageStorage.js', () => ({ destroyImage: (...a) => track('destroyImage')(...a) }));
vi.mock('../../src/utils/organizations.js', () => ({
  handOverWorkspace: (...a) => track('handOverWorkspace')(...a),
  removeOrganizationIfEmpty: (...a) => track('removeOrganizationIfEmpty', true)(...a),
}));
vi.mock('../../src/utils/groups.js', () => ({ leaveGroupsOnDelete: (...a) => track('leaveGroupsOnDelete')(...a) }));

const { purgeUser } = await import('../../src/utils/accountDeletion.js');

describe('purgeUser', () => {
  beforeEach(() => { calls.length = 0; });

  it('clears the user, their sessions and workspace, in a safe order', async () => {
    const user = { _id: 'u1', orgId: 'o1', role: 'owner', avatarUrl: 'https://res.cloudinary.com/x.png', avatarPublicId: 'pub1' };
    const result = await purgeUser(user);
    const names = calls.map((c) => c[0]);

    expect(result).toEqual({ workspaceRemoved: true });
    expect(names).toContain('destroyImage');
    for (const n of ['Session.deleteMany', 'PendingEmailChange.deleteMany', 'PendingDeviceLogin.deleteMany', 'PendingAccountDeletion.deleteMany', 'PasswordReset.deleteMany']) {
      expect(names).toContain(n);
    }
    // hand the workspace over BEFORE the user disappears, and only clean up the
    // workspace AFTER, so it is never wiped while another member still needs it.
    expect(names.indexOf('handOverWorkspace')).toBeLessThan(names.indexOf('User.deleteOne'));
    expect(names.indexOf('User.deleteOne')).toBeLessThan(names.indexOf('leaveGroupsOnDelete'));
    expect(names.indexOf('leaveGroupsOnDelete')).toBeLessThan(names.indexOf('removeOrganizationIfEmpty'));
    expect(calls.find((c) => c[0] === 'removeOrganizationIfEmpty')[1]).toBe('o1');
  });

  it('skips avatar cleanup when the user has none', async () => {
    await purgeUser({ _id: 'u2', orgId: 'o2', role: 'member' });
    expect(calls.map((c) => c[0])).not.toContain('destroyImage');
  });
});
