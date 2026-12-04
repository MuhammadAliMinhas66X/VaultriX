// Deletes one user and their data straight from the database.
//
//   node scripts/deleteUser.js someone@example.com          -> preview only, deletes nothing
//   node scripts/deleteUser.js someone@example.com --yes    -> actually deletes
//
// Uses MONGODB_URI from backend/.env, so point that at the database you mean
// (local or Atlas). Same rules as the admin panel's "Delete account": the workspace
// is handed to another member if there is one, and wiped if this user was the last.
import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../src/models/User.js';
import Organization from '../src/models/Organization.js';
import Account from '../src/models/Account.js';
import Expense from '../src/models/Expense.js';
import Loan from '../src/models/Loan.js';
import Bill from '../src/models/Bill.js';
import Budget from '../src/models/Budget.js';
import Goal from '../src/models/Goal.js';
import Committee from '../src/models/Committee.js';
import IncomeStream from '../src/models/IncomeStream.js';
import Group from '../src/models/Group.js';
import { purgeUser } from '../src/utils/accountDeletion.js';

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith('--'));
const confirmed = args.includes('--yes');

if (!email) {
  console.error('Usage: node scripts/deleteUser.js someone@example.com [--yes]');
  process.exit(1);
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);

  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user) {
    console.log(`No account found for ${email}.`);
    return;
  }

  const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  if (adminEmail && user.email === adminEmail) {
    console.log("That is the admin account (ADMIN_EMAIL). It can't be deleted.");
    return;
  }

  const orgId = user.orgId;
  const others = orgId ? await User.countDocuments({ orgId, _id: { $ne: user._id } }) : 0;
  const counts = orgId
    ? {
        accounts: await Account.countDocuments({ orgId }),
        expenses: await Expense.countDocuments({ orgId }),
        loans: await Loan.countDocuments({ orgId }),
        bills: await Bill.countDocuments({ orgId }),
        budgets: await Budget.countDocuments({ orgId }),
        goals: await Goal.countDocuments({ orgId }),
        committees: await Committee.countDocuments({ orgId }),
        incomeStreams: await IncomeStream.countDocuments({ orgId }),
      }
    : {};
  const groups = await Group.countDocuments({ 'members.userId': user._id });
  const org = orgId ? await Organization.findById(orgId).select('name').lean() : null;

  console.log(`User:       ${user.name} <${user.email}>  (role: ${user.role || 'n/a'})`);
  console.log(`Workspace:  ${org?.name || '(none)'}  - ${others} other member(s)`);
  console.log(`Groups:     ${groups}`);
  console.log('Workspace data:', JSON.stringify(counts));
  console.log(
    others > 0
      ? 'Other members share this workspace, so their data stays; only this user is removed.'
      : 'This user is the only member, so the whole workspace and its data will be deleted.'
  );

  if (!confirmed) {
    console.log('\nNothing was deleted. Run again with --yes to delete.');
    return;
  }

  const { workspaceRemoved } = await purgeUser(user);
  console.log(`\nDeleted ${user.email}.${workspaceRemoved ? ' Workspace and its data were removed too.' : ''}`);
}

run()
  .catch((error) => {
    console.error('Failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
