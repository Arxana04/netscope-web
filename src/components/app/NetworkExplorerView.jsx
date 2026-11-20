import React, { useState, useEffect, useRef } from 'react';
import { 
  Network, 
  ZoomIn, 
  ZoomOut, 
  Maximize2, 
  Filter, 
  AlertTriangle, 
  ShieldCheck, 
  X, 
  Layers, 
  Radio, 
  Cpu, 
  Info 
} from 'lucide-react';

export default function NetworkExplorerView({ captureData }) {
  const canvasRef = useRef(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [protocolFilter, setProtocolFilter] = useState('ALL');
  const [highlightThreats, setHighlightThreats] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Synthesize graph nodes from sample hosts
  const nodes = [
    { id: '192.168.1.1', label: '192.168.1.1', dns: 'gateway.lan', role: 'Default Gateway', x: 400, y: 300, radius: 18, suspicious: false, category: 'gateway' },
    { id: '192.168.1.10', label: '192.168.1.10', dns: 'db-node01.lan', role: 'Internal DB Host', x: 260, y: 220, radius: 16, suspicious: true, note: 'Egress traffic spike victim', category: 'server' },
    { id: '198.51.100.20', label: '198.51.100.20', dns: 'api.partner.net', role: 'External Partner Service', x: 120, y: 150, radius: 14, suspicious: true, note: 'Massive burst destination', category: 'external' },
    { id: '192.168.1.55', label: '192.168.1.55', dns: 'ws-dev-14.lan', role: 'Developer Workstation', x: 280, y: 400, radius: 14, suspicious: true, note: 'Vertical port sweep attacker', category: 'threat' },
    { id: '192.168.1.88', label: '192.168.1.88', dns: 'bms-ctrl.lan', role: 'IoT Controller', x: 550, y: 380, radius: 13, suspicious: true, note: 'C2 beaconing client', category: 'threat' },
    { id: '203.0.113.44', label: '203.0.113.44', dns: 'update.c2-pool.xyz', role: 'External Host', x: 700, y: 440, radius: 14, suspicious: true, note: 'C2 Server (30s interval)', category: 'threat' },
    { id: '192.168.1.99', label: '192.168.1.99', dns: 'ws-finance-09.lan', role: 'Finance Workstation', x: 450, y: 160, radius: 14, suspicious: true, note: 'DNS exfiltration actor', category: 'threat' },
    { id: '192.168.1.11', label: '192.168.1.11', dns: 'ws-sales-02.lan', role: 'Sales Workstation', x: 580, y: 200, radius: 12, suspicious: false, category: 'workstation' },
    { id: '192.168.1.12', label: '192.168.1.12', dns: 'ws-marketing.lan', role: 'Marketing Laptop', x: 340, y: 120, radius: 11, suspicious: false, category: 'workstation' },
    { id: '192.168.1.20', label: '192.168.1.20', dns: 'print-server.lan', role: 'Print Server', x: 210, y: 320, radius: 12, suspicious: false, category: 'server' },
    { id: '198.51.100.10', label: '198.51.100.10', dns: 'cdn.edge.net', role: 'External CDN', x: 670, y: 180, radius: 12, suspicious: false, category: 'external' },
  ];

  const links = [
    { source: '192.168.1.10', target: '198.51.100.20', protocol: 'TLS', bytes: 438875, packets: 338, suspicious: true },
    { source: '192.168.1.10', target: '192.168.1.1', protocol: 'ARP', bytes: 8900, packets: 110, suspicious: false },
    { source: '192.168.1.55', target: '192.168.1.10', protocol: 'TCP', bytes: 2600, packets: 42, suspicious: true },
    { source: '192.168.1.88', target: '203.0.113.44', protocol: 'TCP', bytes: 2450, packets: 20, suspicious: true },
    { source: '192.168.1.99', target: '192.168.1.1', protocol: 'DNS', bytes: 12450, packets: 122, suspicious: true },
    { source: '192.168.1.11', target: '198.51.100.10', protocol: 'TLS', bytes: 10400, packets: 85, suspicious: false },
    { source: '192.168.1.11', target: '192.168.1.1', protocol: 'TCP', bytes: 2000, packets: 13, suspicious: false },
    { source: '192.168.1.12', target: '192.168.1.1', protocol: 'HTTP', bytes: 6200, packets: 40, suspicious: false },
    { source: '192.168.1.20', target: '192.168.1.10', protocol: 'TCP', bytes: 4100, packets: 28, suspicious: false },
  ];

  // Draw Graph on HTML5 Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    let animId;
    let pulseT = 0;

    const render = () => {
      pulseT += 0.04;
      ctx.clearRect(0, 0, width, height);
      ctx.save();

      // Pan & Zoom transform
      ctx.translate(offset.x, offset.y);
      ctx.scale(zoom, zoom);

      // 1. Draw Links
      links.forEach((link) => {
        if (protocolFilter !== 'ALL' && link.protocol !== protocolFilter) return;

        const sNode = nodes.find(n => n.id === link.source);
        const tNode = nodes.find(n => n.id === link.target);
        if (!sNode || !tNode) return;

        const isThreat = highlightThreats && link.suspicious;

        ctx.beginPath();
        ctx.moveTo(sNode.x, sNode.y);
        ctx.lineTo(tNode.x, tNode.y);

        if (isThreat) {
          ctx.strokeStyle = 'rgba(255, 51, 102, 0.7)';
          ctx.lineWidth = 2.5;
        } else {
          ctx.strokeStyle = 'rgba(168, 255, 0, 0.2)';
          ctx.lineWidth = 1.2;
        }
        ctx.stroke();

        // Moving data packet along line
        const packetProgress = (pulseT * 0.4 + (link.bytes % 10) * 0.1) % 1;
        const px = sNode.x + (tNode.x - sNode.x) * packetProgress;
        const py = sNode.y + (tNode.y - sNode.y) * packetProgress;

        ctx.beginPath();
        ctx.arc(px, py, isThreat ? 3 : 2, 0, Math.PI * 2);
        ctx.fillStyle = isThreat ? '#FF3366' : '#A8FF00';
        ctx.fill();
      });

      // 2. Draw Nodes
      nodes.forEach((node) => {
        const isThreat = highlightThreats && node.suspicious;
        const isSelected = selectedNode?.id === node.id;

        // Threat Halo Pulse
        if (isThreat) {
          const haloR = node.radius + 6 + Math.sin(pulseT * 2 + node.x) * 4;
          ctx.beginPath();
          ctx.arc(node.x, node.y, haloR, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 51, 102, 0.15)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 51, 102, 0.4)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Selection Ring
        if (isSelected) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + 5, 0, Math.PI * 2);
          ctx.strokeStyle = '#A8FF00';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Core Node Circle
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        ctx.fillStyle = isThreat ? '#16080C' : '#0A140F';
        ctx.fill();
        ctx.strokeStyle = isThreat ? '#FF3366' : '#A8FF00';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Node Center Dot
        ctx.beginPath();
        ctx.arc(node.x, node.y, 3, 0, Math.PI * 2);
        ctx.fillStyle = isThreat ? '#FF3366' : '#A8FF00';
        ctx.fill();

        // Label
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillStyle = isSelected ? '#A8FF00' : isThreat ? '#FFA0B0' : '#D9DEE0';
        ctx.textAlign = 'center';
        ctx.fillText(node.label, node.x, node.y + node.radius + 14);
      });

      ctx.restore();
      animId = requestAnimationFrame(render);
    };

    render();

    return () => cancelAnimationFrame(animId);
  }, [offset, zoom, protocolFilter, highlightThreats, selectedNode]);

  // Click on Canvas to Select Node
  const handleCanvasClick = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = (e.clientX - rect.left - offset.x) / zoom;
    const mouseY = (e.clientY - rect.top - offset.y) / zoom;

    const clicked = nodes.find(n => {
      const dist = Math.hypot(n.x - mouseX, n.y - mouseY);
      return dist <= n.radius + 6;
    });

    setSelectedNode(clicked || null);
  };

  const handleMouseDown = (e) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    setOffset({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  };

  const handleMouseUp = () => setIsDragging(false);

  const resetView = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setSelectedNode(null);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      
      {/* Top Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#A8FF00]/20 bg-[#0A100D] text-[10px] font-mono tracking-widest uppercase text-[#A8FF00] mb-2">
            <Network className="w-3.5 h-3.5" />
            <span>Topological Graph Inspector</span>
          </div>
          <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-white">
            Network Relationship Explorer
          </h2>
          <p className="text-xs text-[#89938D]">
            Interactive topology visualizer. Inspect host clusters, lateral communication paths, and anomalous beacons.
          </p>
        </div>

        {/* Protocol Filter Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#0A100D] border border-white/[0.08] text-xs font-mono">
          {['ALL', 'TLS', 'HTTP', 'DNS', 'TCP'].map((proto) => (
            <button
              key={proto}
              onClick={() => setProtocolFilter(proto)}
              className={`px-3 py-1.5 rounded-lg uppercase text-[11px] transition-all ${
                protocolFilter === proto
                  ? 'bg-[#A8FF00] text-[#050807] font-bold'
                  : 'text-[#89938D] hover:text-white'
              }`}
            >
              {proto}
            </button>
          ))}
        </div>
      </div>

      {/* Main Interactive Canvas Area */}
      <div className="relative rounded-2xl bg-[#050807] border border-[#A8FF00]/25 overflow-hidden shadow-2xl h-[580px]">
        
        {/* Canvas */}
        <canvas
          ref={canvasRef}
          width={900}
          height={580}
          onClick={handleCanvasClick}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          className="w-full h-full cursor-crosshair"
        />

        {/* View Controls Toolbar */}
        <div className="absolute top-4 left-4 flex items-center gap-2 bg-[#0A100D]/90 backdrop-blur-md px-3 py-2 rounded-xl border border-white/10 text-xs font-mono">
          <button 
            onClick={() => setZoom(z => Math.min(2.5, z + 0.2))} 
            className="p-1 hover:text-[#A8FF00] transition-colors"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button 
            onClick={() => setZoom(z => Math.max(0.4, z - 0.2))} 
            className="p-1 hover:text-[#A8FF00] transition-colors"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button 
            onClick={resetView} 
            className="p-1 hover:text-[#A8FF00] transition-colors"
            title="Reset View"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <div className="h-4 w-px bg-white/10 mx-1" />
          <button
            onClick={() => setHighlightThreats(!highlightThreats)}
            className={`px-2 py-0.5 rounded text-[10px] font-mono transition-all ${
              highlightThreats ? 'bg-[#FF3366]/20 text-[#FF3366] border border-[#FF3366]/40' : 'text-[#89938D]'
            }`}
          >
            {highlightThreats ? 'Threat Highlights ON' : 'Threats Muted'}
          </button>
        </div>

        {/* HUD Telemetry Legend */}
        <div className="absolute bottom-4 left-4 hidden sm:flex items-center gap-4 bg-[#0A100D]/80 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/10 text-[10px] font-mono text-[#89938D]">
          <span className="flex items-center gap-1.5 text-white">
            <span className="w-2 h-2 rounded-full bg-[#A8FF00]" />
            Internal Host
          </span>
          <span className="flex items-center gap-1.5 text-[#FF3366]">
            <span className="w-2 h-2 rounded-full bg-[#FF3366]" />
            Anomalous Entity
          </span>
          <span className="flex items-center gap-1.5 text-[#70D900]">
            <span className="w-2 h-2 rounded-full bg-[#70D900]" />
            Active Flow
          </span>
        </div>

        {/* Selected Node Inspector Drawer */}
        {selectedNode && (
          <div className="absolute top-4 right-4 w-80 glass-panel-elevated p-5 rounded-2xl border-[#A8FF00]/40 shadow-2xl space-y-4 animate-in slide-in-from-right duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full ${selectedNode.suspicious ? 'bg-[#FF3366] animate-ping' : 'bg-[#A8FF00]'}`} />
                <span className="font-mono text-xs font-bold text-white uppercase">{selectedNode.role}</span>
              </div>
              <button 
                onClick={() => setSelectedNode(null)}
                className="text-[#89938D] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 font-mono text-xs">
              <div>
                <div className="text-[10px] text-[#89938D]">IP ADDRESS</div>
                <div className="text-white font-bold">{selectedNode.id}</div>
              </div>

              <div>
                <div className="text-[10px] text-[#89938D]">DNS RESOLUTION</div>
                <div className="text-[#A8FF00]">{selectedNode.dns}</div>
              </div>

              <div>
                <div className="text-[10px] text-[#89938D]">CLASSIFICATION</div>
                <div className="text-[#D9DEE0]">{selectedNode.category}</div>
              </div>

              {selectedNode.note && (
                <div className="p-3 rounded-xl bg-[#FF3366]/10 border border-[#FF3366]/30 text-[#FF3366] text-[11px] leading-relaxed">
                  <div className="font-bold flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>FORENSIC FLAG</span>
                  </div>
                  <div className="mt-1 text-white">{selectedNode.note}</div>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-white/[0.06] flex justify-between text-[11px] font-mono text-[#89938D]">
              <span>Active Flows: 12</span>
              <span>Bytes: 442 KB</span>
            </div>
          </div>
        )}

      </div>

    </div>
  );
}

