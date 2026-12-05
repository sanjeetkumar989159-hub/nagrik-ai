import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import RequireAdmin from '../src/components/RequireAdmin';
import { CivicAssistantWidget } from '../src/components/CivicAssistantWidget';
import { StatusBadge } from '../src/components/StatusBadge';
import { Navbar } from '../src/components/Navbar';
import { PhoneAuthModal } from '../src/components/PhoneAuthModal';
import { SubmitComplaintPage } from '../src/pages/SubmitComplaintPage';
import { AdminDashboard } from '../src/pages/AdminDashboard';
import { TrackComplaintPage } from '../src/pages/TrackComplaintPage';
import { CitizenPortal } from '../src/pages/CitizenPortal';
import { CitizenDashboard } from '../src/pages/CitizenDashboard';
import { FaqContactPage } from '../src/pages/FaqContactPage';
import { AiSettingsPage } from '../src/pages/AiSettingsPage';
import { INITIAL_SEED_COMPLAINTS } from '../src/services/complaintsService';

const mockFirebaseConfigured = vi.fn(() => false);

// Mock Firebase & Leaflet map component for deterministic JSDOM tests
vi.mock('../src/services/firebase', () => ({
  app: null,
  auth: null,
  db: null,
  storage: null,
  firebaseConfig: {},
  isFirebaseConfigured: () => mockFirebaseConfigured()
}));

vi.mock('../src/components/CivicLeafletMap', () => ({
  CivicLeafletMap: () => <div data-testid="mock-leaflet-map">Map Mock</div>
}));

describe('UI Components, Accessibility, Workflows & Security Guards', () => {
  it('RequireAdmin blocks non-admin role, unlocks in demo mode, and blocks client toggle when Firebase is configured', () => {
    mockFirebaseConfigured.mockReturnValue(false);
    const onSwitch = vi.fn();
    const { rerender } = render(
      <RequireAdmin currentRole="citizen" onSwitchToAdmin={onSwitch}>
        <div>Secret Admin Console</div>
      </RequireAdmin>
    );

    expect(screen.getByText(/Authorized Municipal Access Required/i)).toBeInTheDocument();
    expect(screen.queryByText('Secret Admin Console')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Enter Demo Evaluation Admin Session/i }));
    expect(onSwitch).toHaveBeenCalledTimes(1);

    rerender(
      <RequireAdmin currentRole="admin">
        <div>Secret Admin Console</div>
      </RequireAdmin>
    );
    expect(screen.getByText('Secret Admin Console')).toBeInTheDocument();

    // When Firebase IS configured, client-side currentRole='admin' must NOT grant access
    mockFirebaseConfigured.mockReturnValue(true);
    rerender(
      <RequireAdmin currentRole="admin" onSwitchToAdmin={onSwitch}>
        <div>Secret Admin Console</div>
      </RequireAdmin>
    );
    expect(screen.getByText(/Authorized Municipal Access Required/i)).toBeInTheDocument();
    expect(screen.queryByText(/Enter Demo Evaluation Admin Session/i)).not.toBeInTheDocument();
    mockFirebaseConfigured.mockReturnValue(false);
  });

  it('CivicAssistantWidget preserves context across turns, shows quick follow-ups, and triggers prefill', () => {
    const onPrefill = vi.fn();
    render(
      <CivicAssistantWidget
        isOpen={true}
        onClose={vi.fn()}
        onPrefillComplaint={onPrefill}
      />
    );

    const input = screen.getByLabelText(/Describe your civic issue/i);
    fireEvent.change(input, {
      target: { value: 'Hanging live wire sparking near St. Jude School Gate 2 Ward 12' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Send message/i }));

    expect(screen.getByText(/AI Suggestions \(Rule-Based Heuristic\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Verified Context & Official Directory/i)).toBeInTheDocument();

    const prefillBtn = screen.getByRole('button', { name: /Pre-fill Complaint Form/i });
    fireEvent.click(prefillBtn);
    expect(onPrefill).toHaveBeenCalledTimes(1);
    expect(onPrefill.mock.calls[0][0].category).toBe('electricity');
    expect(onPrefill.mock.calls[0][0].severity).toBe('Emergency');
  });

  it('SubmitComplaintPage shows live heuristic triage and accessible validation errors', async () => {
    render(
      <SubmitComplaintPage
        currentUser={{ uid: 'usr-1', name: 'Rohan', phoneNumber: '9876543210' }}
        setActivePage={vi.fn()}
        setSelectedComplaintId={vi.fn()}
      />
    );

    await screen.findByTestId('mock-leaflet-map');

    fireEvent.click(screen.getByRole('button', { name: /Submit Complaint to Dispatch/i }));
    expect(screen.getByText(/Complaint title must be at least 8 characters/i)).toBeInTheDocument();

    const titleInput = screen.getByLabelText(/Complaint Title/i);
    fireEvent.change(titleInput, {
      target: { value: 'Overflowing garbage bin near market square' }
    });
    expect(screen.getByText(/Live AI Triage Analysis/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Apply AI Suggestion/i }));

    const catSelect = screen.getByLabelText(/^Category/i);
    expect(catSelect.value).toBe('garbage-collection');
  });

  it('AdminDashboard displays High-Priority KPI, filters, tabs, and enforces status transition validation', async () => {
    render(
      <AdminDashboard
        complaints={INITIAL_SEED_COMPLAINTS}
        currentRole="admin"
        currentUser={{ role: 'admin' }}
        setActivePage={vi.fn()}
        setSelectedComplaintId={vi.fn()}
      />
    );

    expect(screen.getByText(/Total Complaints/i)).toBeInTheDocument();
    expect(screen.getByText(/High Priority/i)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Category-Wise Analytics/i })).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Search complaints/i);
    fireEvent.change(searchInput, { target: { value: '7842B109' } });
    expect(screen.getByText(/Showing/i)).toHaveTextContent('1');

    // Open status modal and verify validation error when marking Resolved without remarks
    fireEvent.click(screen.getByRole('button', { name: /Update Status/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Workflow Status/i), { target: { value: 'Resolved' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Update & Notify Citizen/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Administrative remarks/i);
  });

  it('StatusBadge renders Rejected badge accurately', () => {
    render(<StatusBadge status="Rejected" />);
    expect(screen.getByText('Rejected')).toBeInTheDocument();
  });

  it('TrackComplaintPage renders stepper, AI triage advisory box, and handles search & image modal Escape', async () => {
    const setSelected = vi.fn();
    render(
      <TrackComplaintPage
        selectedComplaintId="NAG-2026-7842B109"
        setSelectedComplaintId={setSelected}
        setActivePage={vi.fn()}
        recentComplaints={INITIAL_SEED_COMPLAINTS}
      />
    );

    await screen.findByTestId('mock-leaflet-map');
    expect(screen.getByText(/AI Triage Suggestion \(Advisory Only\)/i)).toBeInTheDocument();
    expect(screen.getByText(/1\. Submitted/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Inspect reported incident photograph/i }));
    expect(screen.getByRole('dialog', { name: /Photographic Evidence Inspector/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('CitizenPortal provides accessible filtering, keyboard complaint cards, and auth check on My Grievances', () => {
    const onOpenAuth = vi.fn();
    render(
      <CitizenPortal
        complaints={INITIAL_SEED_COMPLAINTS}
        currentUser={null}
        setActivePage={vi.fn()}
        setSelectedComplaintId={vi.fn()}
        onOpenAuthModal={onOpenAuth}
      />
    );

    const searchBox = screen.getByLabelText(/Search grievances/i);
    fireEvent.change(searchBox, { target: { value: '6102A882' } });
    expect(screen.getByText(/Showing/i)).toHaveTextContent('1');

    fireEvent.click(screen.getByRole('tab', { name: /My Filed Grievances/i }));
    expect(onOpenAuth).toHaveBeenCalledTimes(1);
  });

  it('CitizenDashboard switches tabs cleanly and saves sanitized profile edits', async () => {
    const onProfileUpdated = vi.fn();
    render(
      <CitizenDashboard
        currentUser={{ uid: 'usr-demo-01', name: 'Aditya Sharma', phoneNumber: '+91 98450 12891' }}
        userComplaints={[INITIAL_SEED_COMPLAINTS[0]]}
        setActivePage={vi.fn()}
        setSelectedComplaintId={vi.fn()}
        onProfileUpdated={onProfileUpdated}
      />
    );

    fireEvent.click(screen.getByRole('tab', { name: /Citizen Profile & Address/i }));
    fireEvent.click(screen.getByRole('button', { name: /Edit Profile/i }));
    const nameInput = screen.getByLabelText(/Full Name/i);
    fireEvent.change(nameInput, { target: { value: '<b>Aditya S.</b>' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Profile/i }));

    await screen.findByRole('button', { name: /Edit Profile/i });
    expect(onProfileUpdated).toHaveBeenCalledWith(expect.objectContaining({ name: 'Aditya S.' }));
  });

  it('PhoneAuthModal has no bypass backdoor and validates Indian phone input accessibly', () => {
    render(
      <PhoneAuthModal isOpen={true} onClose={vi.fn()} onAuthSuccess={vi.fn()} />
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByText(/bypass SMS/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Indian Mobile Number/i), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: /Send SMS Verification Code/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid 10-digit Indian mobile/i);
  });

  it('FaqContactPage, AiSettingsPage, and Navbar support accessible navigation and controls', () => {
    const { rerender } = render(<FaqContactPage setActivePage={vi.fn()} />);
    const firstFaq = screen.getByRole('button', { name: /What is the format/i });
    expect(firstFaq).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(firstFaq);
    expect(firstFaq).toHaveAttribute('aria-expanded', 'false');

    rerender(<AiSettingsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Verify Engine Connection/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Local heuristic engine is active/i);

    rerender(
      <Navbar
        activePage="home"
        setActivePage={vi.fn()}
        currentUser={null}
        currentRole="citizen"
        onOpenPhoneAuth={vi.fn()}
        onSwitchRole={vi.fn()}
        onLogout={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  });

  it('App end-to-end flow: skip link, open AI assistant, classify, and pre-fill SubmitComplaintPage', async () => {
    const { App } = await import('../src/App');
    render(<App />);

    expect(screen.getByRole('link', { name: /Skip to main content/i })).toBeInTheDocument();

    const openAssistantBtn = await screen.findByRole('button', { name: /Open NAGRIK AI Civic Assistant/i });
    fireEvent.click(openAssistantBtn);
    const assistantInput = await screen.findByLabelText(/Describe your civic issue/i);
    fireEvent.change(assistantInput, {
      target: { value: 'Open manhole overflowing raw sewage near Sector 18 market road for 3 days' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Send message/i }));

    fireEvent.click(screen.getByRole('button', { name: /Pre-fill Complaint Form/i }));

    const titleField = await screen.findByLabelText(/Complaint Title/i);
    expect(titleField.value).toMatch(/Open manhole/i);
    await screen.findByTestId('mock-leaflet-map');
  });
});
