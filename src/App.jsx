import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Capabilities from './components/Capabilities';
import HowItWorks from './components/HowItWorks';
import HermesIntegration from './components/HermesIntegration';
import Footer from './components/Footer';
import DocModal from './components/DocModal';
import AuthModal from './components/AuthModal';

// Authenticated Application components
import AppLayout from './components/app/AppLayout';
import DashboardView from './components/app/DashboardView';
import CaptureAnalysisView from './components/app/CaptureAnalysisView';
import InvestigationsView from './components/app/InvestigationsView';
import NetworkExplorerView from './components/app/NetworkExplorerView';
import ThreatIntelligenceView from './components/app/ThreatIntelligenceView';
import ReportsView from './components/app/ReportsView';
import SettingsView from './components/app/SettingsView';

import { SAMPLE_CAPTURE_DATA } from './data/sampleDataset';

export default function App() {
  // Navigation: 'landing' or 'app'
  const [currentView, setCurrentView] = useState(() => {
    if (window.location.hash === '#app' || window.location.pathname.startsWith('/app')) {
      return 'app';
    }
    return 'landing';
  });

  // App internal tab: 'overview' | 'upload' | 'investigations' | 'explorer' | 'heuristics' | 'reports' | 'settings'
  const [appTab, setAppTab] = useState('overview');

  // Modals
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Authentication state
  const [authSession, setAuthSession] = useState({
    authenticated: true,
    analyst: 'mahipatni',
    role: 'Senior Forensics Lead',
  });

  // Active Capture Data
  const [activeCapture, setActiveCapture] = useState(SAMPLE_CAPTURE_DATA);
  const [selectedFinding, setSelectedFinding] = useState(null);
  const [backendConnected, setBackendConnected] = useState(false);

  // Synchronize hash with current view
  useEffect(() => {
    const handleHashChange = () => {
      if (window.location.hash === '#app') {
        setCurrentView('app');
      } else if (window.location.hash === '' || window.location.hash === '#') {
        setCurrentView('landing');
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Check Backend REST API availability
  useEffect(() => {
    const checkBackend = async () => {
      try {
        const res = await fetch('/api/status', { method: 'GET' });
        if (res.ok) {
          setBackendConnected(true);
        }
      } catch (e) {
        setBackendConnected(false);
      }
    };
    checkBackend();
  }, []);

  const handleNavigate = (view, targetId) => {
    if (view === 'app') {
      window.location.hash = 'app';
      setCurrentView('app');
      window.scrollTo(0, 0);
    } else {
      window.location.hash = '';
      setCurrentView('landing');
      if (targetId) {
        setTimeout(() => {
          const el = document.getElementById(targetId);
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const handleAnalysisComplete = (newResult) => {
    setActiveCapture(prev => ({
      ...prev,
      ...newResult,
      filename: newResult.filename,
    }));
    setAppTab('investigations');
  };

  const handleSelectSample = () => {
    setActiveCapture(SAMPLE_CAPTURE_DATA);
    setAppTab('overview');
  };

  return (
    <div className="min-h-screen bg-[#050807] text-[#D9DEE0] selection:bg-[#A8FF00]/20 selection:text-[#A8FF00]">
      
      {/* View 1: Public Landing Page */}
      {currentView === 'landing' && (
        <div className="relative">
          <Navbar 
            onNavigate={handleNavigate}
            currentView={currentView}
            onOpenDocs={() => setDocModalOpen(true)}
            onOpenAuth={() => setAuthModalOpen(true)}
          />

          <main>
            <Hero 
              onExplorePlatform={() => handleNavigate('app')}
              onDiscoverCapabilities={() => {
                const el = document.getElementById('capabilities');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              onOpenSample={() => {
                handleNavigate('app');
                setAppTab('investigations');
              }}
            />

            <Capabilities 
              onExploreInApp={() => {
                handleNavigate('app');
                setAppTab('investigations');
              }}
            />

            <HowItWorks 
              onLaunchCapture={() => {
                handleNavigate('app');
                setAppTab('upload');
              }}
            />

            <HermesIntegration />
          </main>

          <Footer 
            onLaunchPlatform={() => handleNavigate('app')}
            onOpenDocs={() => setDocModalOpen(true)}
          />
        </div>
      )}

      {/* View 2: Authenticated Analyst Workspace (/app) */}
      {currentView === 'app' && (
        <AppLayout
          currentTab={appTab}
          onSelectTab={setAppTab}
          onExitApp={() => handleNavigate('landing')}
          activeCapture={activeCapture}
          backendConnected={backendConnected}
          onSwitchCapture={handleSelectSample}
        >
          {appTab === 'overview' && (
            <DashboardView 
              captureData={activeCapture}
              onNavigateTab={setAppTab}
              onSelectFinding={(f) => {
                setSelectedFinding(f);
                setAppTab('investigations');
              }}
            />
          )}

          {appTab === 'upload' && (
            <CaptureAnalysisView 
              onAnalysisComplete={handleAnalysisComplete}
              onSelectSample={handleSelectSample}
            />
          )}

          {appTab === 'investigations' && (
            <InvestigationsView 
              captureData={activeCapture}
              selectedFinding={selectedFinding}
              onGenerateReport={() => setAppTab('reports')}
            />
          )}

          {appTab === 'explorer' && (
            <NetworkExplorerView 
              captureData={activeCapture}
            />
          )}

          {appTab === 'heuristics' && (
            <ThreatIntelligenceView />
          )}

          {appTab === 'reports' && (
            <ReportsView 
              captureData={activeCapture}
            />
          )}

          {appTab === 'settings' && (
            <SettingsView 
              backendConnected={backendConnected}
            />
          )}
        </AppLayout>
      )}

      {/* Global Modals */}
      <DocModal 
        isOpen={docModalOpen}
        onClose={() => setDocModalOpen(false)}
      />

      <AuthModal 
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(session) => {
          setAuthSession(session);
          handleNavigate('app');
        }}
      />

    </div>
  );
}

