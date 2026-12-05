import React, { Suspense, lazy, useState, useEffect, useMemo, useCallback } from 'react';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { PublicHomePage } from './pages/PublicHomePage';

import { subscribeAllComplaints } from './services/complaintsService';
import { initAuthListener, logoutUser } from './services/authService';
import { subscribeUserNotifications } from './services/notificationService';
import { isFirebaseConfigured } from './services/firebase';

// Lazy-load secondary modules & heavy map/chart chunks for instant initial page load
const CitizenPortal = lazy(() =>
  import('./pages/CitizenPortal').then((m) => ({ default: m.CitizenPortal }))
);
const SubmitComplaintPage = lazy(() =>
  import('./pages/SubmitComplaintPage').then((m) => ({ default: m.SubmitComplaintPage }))
);
const TrackComplaintPage = lazy(() =>
  import('./pages/TrackComplaintPage').then((m) => ({ default: m.TrackComplaintPage }))
);
const CitizenDashboard = lazy(() =>
  import('./pages/CitizenDashboard').then((m) => ({ default: m.CitizenDashboard }))
);
const AdminDashboard = lazy(() =>
  import('./pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const AboutPage = lazy(() =>
  import('./pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const FaqContactPage = lazy(() =>
  import('./pages/FaqContactPage').then((m) => ({ default: m.FaqContactPage }))
);
const TermsPrivacyPage = lazy(() =>
  import('./pages/TermsPrivacyPage').then((m) => ({ default: m.TermsPrivacyPage }))
);
const AiSettingsPage = lazy(() =>
  import('./pages/AiSettingsPage').then((m) => ({ default: m.AiSettingsPage }))
);
const PhoneAuthModal = lazy(() =>
  import('./components/PhoneAuthModal').then((m) => ({ default: m.PhoneAuthModal }))
);
const CivicAssistantWidget = lazy(() =>
  import('./components/CivicAssistantWidget').then((m) => ({ default: m.CivicAssistantWidget }))
);

function PageLoadingFallback() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-16 text-center text-xs text-slate-600" role="status">
      Loading workspace module...
    </div>
  );
}

export function App() {
  const [activePage, setActivePage] = useState('home');
  const [complaints, setComplaints] = useState([]);
  const [selectedComplaintId, setSelectedComplaintId] = useState(null);

  // Real authentication & user profile state
  const [currentUser, setCurrentUser] = useState(null);
  const [currentRole, setCurrentRole] = useState('citizen'); // 'citizen' | 'admin'
  const [phoneAuthModalOpen, setPhoneAuthModalOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);

  // AI Civic Assistant Drawer & Draft State
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantDraft, setAssistantDraft] = useState(null);

  // Subscribe to complaints database in real-time
  useEffect(() => {
    const unsubscribeComplaints = subscribeAllComplaints((list) => {
      setComplaints(list);
      if (list.length > 0) {
        setSelectedComplaintId((prev) => prev || list[0].id);
      }
    });

    return () => unsubscribeComplaints();
  }, []);

  // Listen to Auth State
  useEffect(() => {
    const unsubAuth = initAuthListener((userProfile) => {
      setCurrentUser(userProfile);
      if (userProfile?.role) {
        setCurrentRole(userProfile.role);
      } else if (!userProfile) {
        setCurrentRole('citizen');
      }
    });

    return () => unsubAuth();
  }, []);

  // Subscribe to notifications for the current user
  useEffect(() => {
    if (!currentUser?.uid) {
      setNotifications([]);
      return;
    }

    const unsubNotif = subscribeUserNotifications(currentUser.uid, (items) => {
      setNotifications(items);
    });

    return () => unsubNotif();
  }, [currentUser?.uid]);

  const handleSwitchRole = useCallback((newRole) => {
    // Only allow unauthenticated demo role elevation when Firebase is not configured
    if (isFirebaseConfigured() && newRole === 'admin' && currentUser?.role !== 'admin') {
      setActivePage('admin');
      return;
    }
    setCurrentRole(newRole);
    if (newRole === 'admin') {
      setActivePage('admin');
    } else {
      setActivePage('dashboard');
    }
  }, [currentUser?.role]);

  const handleLogout = useCallback(async () => {
    await logoutUser();
    setCurrentUser(null);
    setCurrentRole('citizen');
    setActivePage('home');
  }, []);

  const handleAuthSuccess = useCallback((userProfile) => {
    setCurrentUser(userProfile);
    setCurrentRole(userProfile.role || 'citizen');
    setActivePage('dashboard');
  }, []);

  const handlePrefillFromAssistant = useCallback((draft) => {
    setAssistantDraft(draft);
    setActivePage('report');
  }, []);

  const clearAssistantDraft = useCallback(() => {
    setAssistantDraft(null);
  }, []);

  const openAssistant = useCallback(() => setAssistantOpen(true), []);
  const closeAssistant = useCallback(() => setAssistantOpen(false), []);
  const openPhoneAuth = useCallback(() => setPhoneAuthModalOpen(true), []);
  const closePhoneAuth = useCallback(() => setPhoneAuthModalOpen(false), []);

  // Memoized user complaints & unread count
  const userComplaints = useMemo(() => {
    if (!currentUser) return [];
    return complaints.filter((c) => {
      if (currentUser.uid && c.userId === currentUser.uid) return true;
      if (currentUser.phoneNumber && c.citizenPhone === currentUser.phoneNumber) return true;
      if (currentUser.email && c.citizenEmail === currentUser.email) return true;
      return false;
    });
  }, [complaints, currentUser]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800 antialiased font-sans">
      {/* Accessible Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-blue-900 focus:text-white focus:rounded focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Navbar */}
      <Navbar
        activePage={activePage}
        setActivePage={setActivePage}
        currentUser={currentUser}
        currentRole={currentRole}
        onOpenPhoneAuth={openPhoneAuth}
        onSwitchRole={handleSwitchRole}
        onLogout={handleLogout}
        unreadCount={unreadNotificationsCount}
        onOpenAssistant={openAssistant}
      />

      {/* Main Content Area */}
      <main id="main-content" className="flex-1" tabIndex={-1}>
        {activePage === 'home' && (
          <PublicHomePage
            setActivePage={setActivePage}
            setSelectedComplaintId={setSelectedComplaintId}
            complaints={complaints}
            onOpenAssistant={openAssistant}
          />
        )}

        <Suspense fallback={<PageLoadingFallback />}>
          {activePage === 'feed' && (
            <CitizenPortal
              complaints={complaints}
              currentUser={currentUser}
              currentRole={currentRole}
              activeTab="all"
              setActivePage={setActivePage}
              setSelectedComplaintId={setSelectedComplaintId}
              onOpenAuthModal={openPhoneAuth}
            />
          )}

          {activePage === 'report' && (
            <SubmitComplaintPage
              currentUser={currentUser}
              setActivePage={setActivePage}
              setSelectedComplaintId={setSelectedComplaintId}
              onComplaintCreated={(record) => {
                setSelectedComplaintId(record.id);
              }}
              recentComplaints={complaints}
              assistantDraft={assistantDraft}
              onClearAssistantDraft={clearAssistantDraft}
              onOpenAssistant={openAssistant}
            />
          )}

          {activePage === 'track' && (
            <TrackComplaintPage
              selectedComplaintId={selectedComplaintId}
              setSelectedComplaintId={setSelectedComplaintId}
              setActivePage={setActivePage}
              currentRole={currentRole}
              recentComplaints={complaints}
            />
          )}

          {activePage === 'dashboard' && (
            <CitizenDashboard
              currentUser={currentUser}
              userComplaints={userComplaints}
              setActivePage={setActivePage}
              setSelectedComplaintId={setSelectedComplaintId}
              onProfileUpdated={(up) => setCurrentUser(up)}
            />
          )}

          {activePage === 'admin' && (
            <AdminDashboard
              complaints={complaints}
              currentUser={currentUser}
              currentRole={currentRole}
              setActivePage={setActivePage}
              setSelectedComplaintId={setSelectedComplaintId}
              onSwitchToAdmin={() => handleSwitchRole('admin')}
              onComplaintUpdated={() => {}}
            />
          )}

          {activePage === 'analytics' && <AnalyticsPage complaints={complaints} />}

          {activePage === 'about' && <AboutPage setActivePage={setActivePage} />}

          {activePage === 'faq' && <FaqContactPage setActivePage={setActivePage} />}

          {activePage === 'terms' && <TermsPrivacyPage />}

          {activePage === 'settings' && <AiSettingsPage />}
        </Suspense>
      </main>

      {/* Footer */}
      <Footer setActivePage={setActivePage} />

      {/* Real Phone OTP Auth Modal (loaded only when opened) */}
      {phoneAuthModalOpen && (
        <Suspense fallback={null}>
          <PhoneAuthModal
            isOpen={phoneAuthModalOpen}
            onClose={closePhoneAuth}
            onAuthSuccess={handleAuthSuccess}
          />
        </Suspense>
      )}

      {/* Context-Aware AI Civic Assistant Floating Widget */}
      <Suspense fallback={null}>
        <CivicAssistantWidget
          isOpen={assistantOpen}
          onOpen={openAssistant}
          onClose={closeAssistant}
          onPrefillComplaint={handlePrefillFromAssistant}
        />
      </Suspense>
    </div>
  );
}

export default App;
