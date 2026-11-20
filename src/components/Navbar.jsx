import React, { useState, useEffect } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import Logo from './Logo';

export default function Navbar({ onNavigate, currentView, onOpenDocs, onOpenAuth }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Exactly the 4 core navigation options requested
  const navLinks = [
    { name: 'Product', href: '#product', action: () => onNavigate('landing', 'product') },
    { name: 'Capabilities', href: '#capabilities', action: () => onNavigate('landing', 'capabilities') },
    { name: 'How It Works', href: '#how-it-works', action: () => onNavigate('landing', 'how-it-works') },
    { name: 'Documentation', href: '#docs', action: onOpenDocs },
  ];

  return (
    <header className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
      scrolled 
        ? 'py-2.5 bg-[#050807]/85 backdrop-blur-xl border-b border-[#A8FF00]/10 shadow-[0_4px_30px_rgba(0,0,0,0.5)]' 
        : 'py-4 bg-transparent'
    }`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative flex items-center justify-between min-h-[52px]">
          
          {/* Left: Prominent NetScope Logo */}
          <div 
            onClick={() => onNavigate('landing')}
            className="flex items-center cursor-pointer group z-10"
          >
            <Logo size="md" />
          </div>

          {/* Center: The 4 Navigation Bar Options (Mathematically Centered) */}
          <nav className="hidden lg:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 px-4 py-2 rounded-full glass-panel border-[#A8FF00]/15 shadow-lg">
            {navLinks.map((link) => (
              <button
                key={link.name}
                onClick={link.action}
                className="px-4 py-1.5 text-xs font-medium text-[#89938D] hover:text-[#D9DEE0] transition-colors rounded-full hover:bg-white/[0.04]"
              >
                {link.name}
              </button>
            ))}
          </nav>

          {/* Right: Sign in & Launch Platform grouped together */}
          <div className="hidden md:flex items-center gap-4 z-10">
            <button
              onClick={onOpenAuth}
              className="px-3.5 py-2 text-xs font-medium text-[#89938D] hover:text-white transition-colors"
            >
              Sign in
            </button>

            <button
              onClick={() => onNavigate('app')}
              className="group relative inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider rounded-lg bg-[#A8FF00] text-[#050807] hover:bg-[#b8ff26] transition-all duration-200 glow-neon-sm hover:scale-[1.02]"
            >
              <span>Launch Platform</span>
              <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>

          {/* Mobile Actions */}
          <div className="md:hidden flex items-center gap-2 z-10">
            <button
              onClick={() => onNavigate('app')}
              className="px-3 py-1.5 text-[11px] font-semibold uppercase rounded bg-[#A8FF00] text-[#050807]"
            >
              Launch
            </button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-[#89938D] hover:text-white"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>

        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#0A100D] border-b border-[#A8FF00]/20 px-6 py-4 space-y-3 mt-3 animate-in fade-in duration-200">
          {navLinks.map((link) => (
            <button
              key={link.name}
              onClick={() => {
                link.action();
                setMobileMenuOpen(false);
              }}
              className="block w-full text-left py-2 text-sm text-[#89938D] hover:text-[#A8FF00]"
            >
              {link.name}
            </button>
          ))}
          <div className="pt-3 border-t border-white/10 flex flex-col gap-2">
            <button
              onClick={() => {
                onOpenAuth();
                setMobileMenuOpen(false);
              }}
              className="w-full text-left py-2 text-sm text-[#89938D] hover:text-white"
            >
              Sign in
            </button>
            <button
              onClick={() => {
                onNavigate('app');
                setMobileMenuOpen(false);
              }}
              className="w-full py-2.5 rounded bg-[#A8FF00] text-[#050807] font-semibold text-center text-xs tracking-wider uppercase"
            >
              Launch Platform
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
