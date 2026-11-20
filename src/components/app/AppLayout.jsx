import React, { useState } from 'react';
import { 
  LayoutDashboard, 
  UploadCloud, 
  FileSearch, 
  Network, 
  ShieldAlert, 
  FileText, 
  Settings, 
  LogOut, 
  ChevronRight, 
  ShieldCheck, 
  Terminal, 
  Radio, 
  RefreshCw,
  FolderOpen,
  Menu,
  X
} from 'lucide-react';
import Logo from '../Logo';

export default function AppLayout({ 
  currentTab, 
  onSelectTab, 
  onExitApp, 
  activeCapture, 
  onSwitchCapture,
  backendConnected,
  children 
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const menuItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'upload', label: 'New Analysis', icon: UploadCloud, badge: 'PCAP' },
    { id: 'investigations', label: 'Investigations', icon: FileSearch, badgeCount: activeCapture?.findings?.length || 5 },
    { id: 'explorer', label: 'Network Explorer', icon: Network },
    { id: 'heuristics', label: 'Threat Intelligence', icon: ShieldAlert },
    { id: 'reports', label: 'Reports', icon: FileText },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#050807] text-[#D9DEE0] flex flex-col md:flex-row antialiased">
      
      {/* Mobile Top Header */}
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-[#0A100D] border-b border-[#A8FF00]/10">
        <Logo size="sm" />

        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#A8FF00]/10 text-[#A8FF00] border border-[#A8FF00]/20">
            AIR-GAP
          </span>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-1.5 rounded text-[#89938D] hover:text-white"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Persistent Left Sidebar */}
      <aside className={`fixed md:static inset-y-0 left-0 z-40 w-64 bg-[#0A100D] border-r border-[#A8FF00]/10 flex flex-col justify-between transition-transform duration-300 ${
        sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
      }`}>
        
        {/* Top Branding */}
        <div>
          <div className="p-4 border-b border-white/[0.06] flex items-center justify-between">
            <div 
              onClick={() => { onSelectTab('overview'); setSidebarOpen(false); }}
              className="cursor-pointer group flex flex-col gap-1"
            >
              <Logo size="md" />
              <div className="text-[9px] font-mono text-[#89938D] tracking-widest uppercase pl-1">
                Analyst Cockpit
              </div>
            </div>
          </div>

          {/* Active Capture Quick Pill */}
          <div className="p-3 mx-3 my-3 rounded-xl bg-[#050807] border border-white/[0.06] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#89938D]">
              <span className="flex items-center gap-1.5">
                <FolderOpen className="w-3 h-3 text-[#A8FF00]" />
                <span>LOADED CAPTURE</span>
              </span>
              <span className="text-[#A8FF00]">READY</span>
            </div>
            <div className="text-xs font-mono font-medium text-white truncate">
              {activeCapture?.filename || 'sample.pcap'}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-[#89938D] pt-0.5">
              <span>{activeCapture?.total_packets?.toLocaleString() || '1,480'} pkts</span>
              <span>{(activeCapture?.total_bytes / 1024).toFixed(1)} KB</span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-[#A8FF00]/10 text-[#A8FF00] border border-[#A8FF00]/30 glow-neon-sm'
                      : 'text-[#89938D] hover:text-[#D9DEE0] hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-[#A8FF00]' : 'text-[#89938D]'}`} />
                    <span>{item.label}</span>
                  </div>

                  {item.badge && (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-white/[0.06] text-[#89938D]">
                      {item.badge}
                    </span>
                  )}
                  {item.badgeCount !== undefined && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#FF3366]/20 text-[#FF3366] font-semibold border border-[#FF3366]/30">
                      {item.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer: System Health & Return */}
        <div className="p-4 border-t border-white/[0.06] space-y-3">
          
          <div className="p-2.5 rounded-lg bg-[#050807] border border-white/[0.04] space-y-1 text-[11px] font-mono">
            <div className="flex items-center justify-between">
              <span className="text-[#89938D]">ENGINE</span>
              <span className="text-[#A8FF00] flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#A8FF00] animate-pulse" />
                Air-Gapped
              </span>
            </div>
            <div className="flex items-center justify-between text-[#89938D]">
              <span>REST API</span>
              <span className={backendConnected ? 'text-[#A8FF00]' : 'text-amber-400'}>
                {backendConnected ? '127.0.0.1:8765' : 'Local Fallback'}
              </span>
            </div>
          </div>

          <button
            onClick={onExitApp}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-mono text-[#89938D] hover:text-[#D9DEE0] hover:bg-white/[0.04] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Return to Landing Page</span>
          </button>
        </div>

      </aside>

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        
        {/* Topbar */}
        <header className="hidden md:flex items-center justify-between px-8 py-3.5 bg-[#0A100D]/80 backdrop-blur-md border-b border-[#A8FF00]/10 sticky top-0 z-30">
          <div className="flex items-center gap-3 text-xs font-mono text-[#89938D]">
            <span className="text-white font-semibold uppercase">{currentTab}</span>
            <span>/</span>
            <span>CAPTURE: {activeCapture?.filename || 'sample.pcap'}</span>
            <span>/</span>
            <span className="text-[#A8FF00]">
              {activeCapture?.total_packets?.toLocaleString() || 1480} PACKETS AUDITED
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => onSelectTab('upload')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#A8FF00]/10 text-[#A8FF00] border border-[#A8FF00]/25 text-xs font-mono uppercase hover:bg-[#A8FF00]/20 transition-colors"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Upload Capture</span>
            </button>

            <button
              onClick={() => onSelectTab('reports')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] text-[#D9DEE0] border border-white/10 text-xs font-mono uppercase hover:text-white hover:border-white/20 transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Export Report</span>
            </button>
          </div>
        </header>

        {/* Dynamic View Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>

      </div>

    </div>
  );
}

