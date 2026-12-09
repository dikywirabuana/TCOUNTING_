/**
 * Adversarial "Dirty Dozen" Security Rules Test Specification for D'Vision.
 * Run against Firebase Emulator Suite (@firebase/rules-unit-testing) when testing rules locally.
 */

export interface SecurityTestCase {
  id: string;
  description: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: {
    uid: string;
    email: string;
    email_verified: boolean;
  } | null;
  payload?: Record<string, unknown>;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 'DD-01',
    description: 'Unauthenticated create on /accountAccess/{userId}',
    operation: 'create',
    path: '/accountAccess/user_1',
    auth: null,
    payload: {
      userId: 'user_1',
      email: 'anon@example.com',
      name: 'Anon',
      status: 'pending',
      role: 'user',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    description: 'Email spoofing with email_verified = false for super admin email',
    operation: 'create',
    path: '/accountAccess/attacker_1',
    auth: { uid: 'attacker_1', email: 'diqwae@gmail.com', email_verified: false },
    payload: {
      userId: 'attacker_1',
      email: 'diqwae@gmail.com',
      name: 'Attacker',
      status: 'active',
      role: 'super_admin',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    description: 'Self-assigned active status by regular user',
    operation: 'create',
    path: '/accountAccess/user_2',
    auth: { uid: 'user_2', email: 'user2@example.com', email_verified: true },
    payload: {
      userId: 'user_2',
      email: 'user2@example.com',
      name: 'User Two',
      status: 'active',
      role: 'user',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    description: 'Self-assigned super_admin role by regular user',
    operation: 'create',
    path: '/accountAccess/user_3',
    auth: { uid: 'user_3', email: 'user3@example.com', email_verified: true },
    payload: {
      userId: 'user_3',
      email: 'user3@example.com',
      name: 'User Three',
      status: 'pending',
      role: 'super_admin',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    description: 'Shadow field injection (isVerified: true) on create',
    operation: 'create',
    path: '/accountAccess/user_4',
    auth: { uid: 'user_4', email: 'user4@example.com', email_verified: true },
    payload: {
      userId: 'user_4',
      email: 'user4@example.com',
      name: 'User Four',
      status: 'pending',
      role: 'user',
      isVerified: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    description: 'Regular user attempts to write /admins/{userId}',
    operation: 'create',
    path: '/admins/user_5',
    auth: { uid: 'user_5', email: 'user5@example.com', email_verified: true },
    payload: {
      userId: 'user_5',
      email: 'user5@example.com',
      role: 'super_admin',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    description: 'Regular user updates own status from pending to active',
    operation: 'update',
    path: '/accountAccess/user_6',
    auth: { uid: 'user_6', email: 'user6@example.com', email_verified: true },
    payload: { status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    description: 'Cross-user PII read on /accountAccess/other_user',
    operation: 'get',
    path: '/accountAccess/other_user',
    auth: { uid: 'user_7', email: 'user7@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    description: 'Non-admin attempts to list /accountAccess',
    operation: 'list',
    path: '/accountAccess',
    auth: { uid: 'user_8', email: 'user8@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    description: 'Invalid path variable ID poisoning',
    operation: 'create',
    path: '/accountAccess/bad$id',
    auth: { uid: 'bad$id', email: 'user9@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    description: 'Oversized name field exceeding 120 characters',
    operation: 'create',
    path: '/accountAccess/user_10',
    auth: { uid: 'user_10', email: 'user10@example.com', email_verified: true },
    payload: {
      userId: 'user_10',
      email: 'user10@example.com',
      name: 'A'.repeat(200),
      status: 'pending',
      role: 'user',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    description: 'Regular user attempts to mutate immutable email/createdAt fields',
    operation: 'update',
    path: '/accountAccess/user_11',
    auth: { uid: 'user_11', email: 'user11@example.com', email_verified: true },
    payload: { email: 'diqwae@gmail.com' },
    expected: 'PERMISSION_DENIED',
  },
];
