import fs from 'fs';
import path from 'path';
import User from '../models/User.js';
import Session from '../models/Session.js';
import PasswordReset from '../models/PasswordReset.js';
import PendingEmailChange from '../models/PendingEmailChange.js';
import PendingDeviceLogin from '../models/PendingDeviceLogin.js';
import PendingAccountDeletion from '../models/PendingAccountDeletion.js';
import { AVATAR_DIR } from '../middleware/upload.js';
import { isImageStorageReady } from '../config/cloudinary.js';
import { destroyImage } from '../services/imageStorage.js';
import { handOverWorkspace, removeOrganizationIfEmpty } from './organizations.js';
import { leaveGroupsOnDelete } from './groups.js';

// Removes one user and everything that hangs off them:
//   - their avatar (local file or Cloudinary), sessions, and pending requests
//   - the workspace goes to another member if there is one (so nobody else loses data)
//   - if they were the LAST member, the whole workspace is wiped: accounts, expenses,
//     loans, bills, budgets, goals, committees, receipts, and the images in Cloudinary
//   - they leave every group (shared balances stay under the old name; a group with
//     nobody left is deleted)
// Used by the admin panel and by scripts/deleteUser.js. The caller is responsible for
// refusing to delete the admin account.
export const purgeUser = async (user) => {
  const userId = user._id;
  const orgId = user.orgId;

  if (user.avatarUrl && user.avatarUrl.startsWith('/uploads/avatars/')) {
    fs.unlink(path.join(AVATAR_DIR, path.basename(user.avatarUrl)), () => {});
  }
  if (user.avatarPublicId && isImageStorageReady()) {
    await destroyImage(user.avatarPublicId, 'upload').catch(() => {});
  }

  await Promise.all([
    Session.deleteMany({ userId }),
    PendingEmailChange.deleteMany({ userId }),
    PendingDeviceLogin.deleteMany({ userId }),
    PendingAccountDeletion.deleteMany({ userId }),
    PasswordReset.deleteMany({ userId }),
  ]);

  await handOverWorkspace(user);
  await User.deleteOne({ _id: userId });
  await leaveGroupsOnDelete(userId);
  const workspaceRemoved = await removeOrganizationIfEmpty(orgId);

  return { workspaceRemoved };
};
