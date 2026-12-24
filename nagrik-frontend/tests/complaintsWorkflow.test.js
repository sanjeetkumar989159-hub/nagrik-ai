import { describe, it, expect, vi } from 'vitest';

// Run integration workflow deterministically without live network Firestore calls
vi.mock('../src/services/firebase', () => ({
  app: null, 
  auth: null,
  db: null, 
  storage: null,
  firebaseConfig: {},
  isFirebaseConfigured: () => false 
}));

import {
  createComplaintRecord,
  updateComplaintStatusFirestore,
  getLocalComplaints,
  subscribeComplaintById
} from '../src/services/complaintsService';
import { fetchDepartments, getDepartmentById } from '../src/services/departmentService';
import {
  createNotification,
  subscribeUserNotifications,
  markNotificationAsRead
} from '../src/services/notificationService';
import {
  isUserAdmin,
  updateUserProfile,
  getCurrentSessionUser,
  logoutUser
} from '../src/services/authService';
import {
  isGeminiConfigured,
  saveRuntimeGeminiKey,
  analyzeComplaintWithGemini
} from '../src/services/geminiAiService';

describe('Complaint Submission, Services & Status Workflow Integration', () => {
  const validPayload = {
    userId: 'usr-test-100',
    citizenName: 'Priya Nair',
    citizenPhone: '9876543210',
    citizenEmail: 'priya@example.in',
    title: 'Broken drinking water pipeline near community gate',
    description: 'Clean water leaking continuously onto the lane for two days causing low pressure.',
    category: 'water-supply',
    subcategory: 'Pipeline Leakage / Burst',
    severity: 'High',
    address: 'Cross 4, Green Glen Layout',
    ward: 'Ward 12 - Green Glen Residential',
    zone: 'South'
  };

  it('creates a unique complaint record, blocks duplicates, enforces admin auth, and transitions lifecycle', async () => {
    const created = await createComplaintRecord(validPayload);
    expect(created.id).toMatch(/^NAG-2026-[A-Z0-9]{8}$/);
    expect(created.status).toBe('Submitted');
    expect(created.timeline).toHaveLength(1);

    await expect(createComplaintRecord(validPayload)).rejects.toThrow(/duplicate/i);

    await expect(
      updateComplaintStatusFirestore(
        created.id,
        'Under Review',
        'Trying unauthorized update',
        null,
        null,
        'Citizen',
        { role: 'citizen' }
      )
    ).rejects.toThrow(/Unauthorized/);

    const stepReview = await updateComplaintStatusFirestore(
      created.id,
      'Under Review',
      'Control room verified pipeline location',
      null,
      'dept-wsb',
      'Duty Officer',
      { role: 'admin' }
    );
    expect(stepReview.status).toBe('Under Review');

    const stepAssigned = await updateComplaintStatusFirestore(
      created.id,
      'Assigned',
      'Assigned to South Division Water Unit',
      null,
      'dept-wsb',
      'Er. Sunil Kulkarni',
      { role: 'admin' }
    );
    expect(stepAssigned.status).toBe('Assigned');

    // Reject unsafe javascript: resolution photo URL
    await expect(
      updateComplaintStatusFirestore(
        created.id,
        'Resolved',
        'Replaced collar joint cleanly',
        'javascript:alert(1)',
        'dept-wsb',
        'Er. Sunil Kulkarni',
        { role: 'admin' }
      )
    ).rejects.toThrow(/Invalid resolution proof URL/i);

    const stepResolved = await updateComplaintStatusFirestore(
      created.id,
      'Resolved',
      'Replaced fractured collar joint and pressure tested line',
      'https://example.com/resolution-proof.jpg',
      'dept-wsb',
      'Er. Sunil Kulkarni',
      { role: 'admin' }
    );
    expect(stepResolved.status).toBe('Resolved');
    expect(stepResolved.resolutionProofUrl).toBe('https://example.com/resolution-proof.jpg');
    expect(stepResolved.timeline).toHaveLength(4);

    const persisted = getLocalComplaints().find((c) => c.id === created.id);
    expect(persisted.status).toBe('Resolved');
    expect(persisted.assignedOfficer).toBe('Er. Sunil Kulkarni');

    let observed = null;
    const unsub = subscribeComplaintById(created.id, (doc) => {
      observed = doc;
    });
    expect(observed?.id).toBe(created.id);
    unsub();
  });

  it('rejects invalid submission inputs at service layer', async () => {
    await expect(
      createComplaintRecord({ ...validPayload, title: 'Bad', citizenPhone: '111' })
    ).rejects.toThrow(/title/i);
  });

  it('provides municipal departments, citizen notifications, and profile services', async () => {
    const depts = await fetchDepartments();
    expect(depts.length).toBeGreaterThanOrEqual(7);
    expect(getDepartmentById('dept-wsb').code).toBe('WSB');

    const notifId = await createNotification(
      'usr-notif-1',
      'Dispatch Notice',
      'Crew assigned',
      'NAG-2026-12345678'
    );
    expect(notifId).toBeTruthy();

    let latestNotifs = [];
    const unsub = subscribeUserNotifications('usr-notif-1', (items) => {
      latestNotifs = items;
    });
    expect(latestNotifs).toHaveLength(1);
    expect(latestNotifs[0].read).toBe(false);

    await markNotificationAsRead('usr-notif-1', notifId);
    expect(latestNotifs[0].read).toBe(true);
    unsub();

    expect(isUserAdmin({ role: 'admin' })).toBe(true);
    expect(isUserAdmin({ role: 'citizen' })).toBe(false);
    const updatedProfile = await updateUserProfile('usr-notif-1', {
      name: '<b>Asha</b>',
      address: 'Sector 14'
    });
    expect(updatedProfile.name).toBe('Asha');
    expect(getCurrentSessionUser()?.name).toBe('Asha');
    await logoutUser();
    expect(getCurrentSessionUser()).toBeNull();
  });

  it('reports UNCONFIGURED cleanly for Gemini when no API key is present and validates live SDK response allowlists', async () => {
    saveRuntimeGeminiKey('');
    expect(isGeminiConfigured()).toBe(false);
    const res = await analyzeComplaintWithGemini('Pothole', 'Deep road crater near school');
    expect(res.isAvailable).toBe(false);
    expect(res.status).toBe('UNCONFIGURED');

    // Mock Gemini SDK response with invalid category/severity to ensure allowlist sanitization
    vi.doMock('@google/generative-ai', () => ({
      GoogleGenerativeAI: class {
        getGenerativeModel() {
          return {
            generateContent: async () => ({
              response: {
                text: () =>
                  JSON.stringify({
                    suggestedCategory: 'Road Damage',
                    suggestedSeverity: 'INVALID_LEVEL',
                    suggestedDepartment: 'Road Maintenance Division',
                    summary: '<script>x</script>Deep crater pothole',
                    isPotentialDuplicate: false,
                    duplicateComplaintId: null,
                    reasoning: 'Detected severe pothole hazard.'
                  })
              }
            })
          };
        }
      }
    }));

    saveRuntimeGeminiKey('valid_test_runtime_key_12345');
    expect(isGeminiConfigured()).toBe(true);
    const liveRes = await analyzeComplaintWithGemini(
      'Deep pothole',
      'Large crater on main carriageway near school',
      null,
      []
    );
    expect(liveRes.isAvailable).toBe(true);
    expect(liveRes.suggestedCategory).toBe('Road Damage');
    expect(liveRes.suggestedSeverity).toBe('Medium'); // sanitized fallback for invalid enum
    expect(liveRes.summary).toBe('Deep crater pothole');
    saveRuntimeGeminiKey('');
    vi.doUnmock('@google/generative-ai');
  });
});
