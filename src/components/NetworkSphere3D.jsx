import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * 3D Network Sphere for netScope Hero
 * Reinterprets Vesper's visual language into a living network intelligence visual.
 * Features:
 * - Connected luminous nodes on spherical coordinates
 * - Curved network paths / chords
 * - Highlighted suspicious connections with alert pulses
 * - Glowing central intelligence core
 * - Ambient floating data signal particles
 * - Slow rotation, gentle breathing scale
 * - Mouse-responsive subtle parallax
 */
export default function NetworkSphere3D({ onNodeSelect }) {
  const mountRef = useRef(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Scene & Camera
    const scene = new THREE.Scene();
    const width = container.clientWidth || 600;
    const height = container.clientHeight || 600;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.z = 18;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    // Main Group
    const networkGroup = new THREE.Group();
    scene.add(networkGroup);

    // 1. Central Intelligence Core
    const coreGeometry = new THREE.SphereGeometry(1.6, 24, 24);
    const coreMaterial = new THREE.MeshBasicMaterial({
      color: 0x0A1810,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });
    const coreMesh = new THREE.Mesh(coreGeometry, coreMaterial);
    networkGroup.add(coreMesh);

    // Inner glowing sphere
    const innerCoreGeo = new THREE.SphereGeometry(1.1, 24, 24);
    const innerCoreMat = new THREE.MeshBasicMaterial({
      color: 0xA8FF00,
      transparent: true,
      opacity: 0.12,
    });
    const innerCore = new THREE.Mesh(innerCoreGeo, innerCoreMat);
    networkGroup.add(innerCore);

    // 2. Generate Network Nodes (Fibonacci sphere distribution)
    const nodeCount = 85;
    const radius = 6.2;
    const nodes = [];
    const phi = Math.PI * (3 - Math.sqrt(5)); // Golden ratio angle

    for (let i = 0; i < nodeCount; i++) {
      const y = 1 - (i / (nodeCount - 1)) * 2; // y goes from 1 to -1
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = phi * i;

      const r = radius * (0.92 + Math.random() * 0.16);
      const x = Math.cos(theta) * radiusAtY * r;
      const z = Math.sin(theta) * radiusAtY * r;
      const posY = y * r;

      const isSuspicious = i === 14 || i === 37 || i === 62; // Designated threat nodes
      const isCoreNode = i % 7 === 0;

      nodes.push({
        position: new THREE.Vector3(x, posY, z),
        isSuspicious,
        isCoreNode,
        originalRadius: r,
        pulseOffset: Math.random() * Math.PI * 2,
      });
    }

    // Node Visuals (Instanced/Individual Meshes)
    const normalNodeGeo = new THREE.SphereGeometry(0.1, 12, 12);
    const normalNodeMat = new THREE.MeshBasicMaterial({ color: 0xA8FF00 });

    const suspiciousNodeGeo = new THREE.SphereGeometry(0.18, 16, 16);
    const suspiciousNodeMat = new THREE.MeshBasicMaterial({ color: 0xFF3366 });

    const coreNodeGeo = new THREE.SphereGeometry(0.14, 14, 14);
    const coreNodeMat = new THREE.MeshBasicMaterial({ color: 0x70D900 });

    nodes.forEach((node) => {
      let mesh;
      if (node.isSuspicious) {
        mesh = new THREE.Mesh(suspiciousNodeGeo, suspiciousNodeMat.clone());
      } else if (node.isCoreNode) {
        mesh = new THREE.Mesh(coreNodeGeo, coreNodeMat);
      } else {
        mesh = new THREE.Mesh(normalNodeGeo, normalNodeMat);
      }
      mesh.position.copy(node.position);
      node.mesh = mesh;
      networkGroup.add(mesh);
    });

    // 3. Network Connections (Lines)
    const normalLineMat = new THREE.LineBasicMaterial({
      color: 0x70D900,
      transparent: true,
      opacity: 0.18,
    });

    const suspiciousLineMat = new THREE.LineBasicMaterial({
      color: 0xFF3366,
      transparent: true,
      opacity: 0.55,
      linewidth: 2,
    });

    const connectionPairs = [];
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dist = nodes[i].position.distanceTo(nodes[j].position);
        if (dist < 3.4) {
          const isSuspicious = nodes[i].isSuspicious || nodes[j].isSuspicious;
          
          // Create line
          const points = [nodes[i].position, nodes[j].position];
          const geometry = new THREE.BufferGeometry().setFromPoints(points);
          const line = new THREE.Line(geometry, isSuspicious ? suspiciousLineMat : normalLineMat);
          networkGroup.add(line);

          connectionPairs.push({
            p1: nodes[i].position,
            p2: nodes[j].position,
            isSuspicious,
            dist,
          });
        }
      }
    }

    // 4. Moving Data Signals / Pulses
    const pulseCount = 14;
    const pulses = [];
    const pulseGeo = new THREE.SphereGeometry(0.06, 8, 8);
    const pulseMatNormal = new THREE.MeshBasicMaterial({ color: 0xA8FF00 });
    const pulseMatThreat = new THREE.MeshBasicMaterial({ color: 0xFF4444 });

    for (let p = 0; p < pulseCount; p++) {
      const pair = connectionPairs[Math.floor(Math.random() * connectionPairs.length)];
      if (pair) {
        const mesh = new THREE.Mesh(pulseGeo, pair.isSuspicious ? pulseMatThreat : pulseMatNormal);
        networkGroup.add(mesh);
        pulses.push({
          mesh,
          p1: pair.p1,
          p2: pair.p2,
          progress: Math.random(),
          speed: 0.003 + Math.random() * 0.005,
          pair,
        });
      }
    }

    // 5. Floating Ambient Data Particles
    const particleCount = 220;
    const particleGeo = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount * 3; i += 3) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const r = Math.cbrt(Math.random()) * 8.5;
      const sinPhi = Math.sin(phi);

      particlePositions[i] = r * sinPhi * Math.cos(theta);
      particlePositions[i + 1] = r * sinPhi * Math.sin(theta);
      particlePositions[i + 2] = r * Math.cos(phi);
    }

    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xA8FF00,
      size: 0.045,
      transparent: true,
      opacity: 0.35,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    networkGroup.add(particles);

    // Mouse Parallax Interaction
    let targetRotationX = 0;
    let targetRotationY = 0;
    let mouseX = 0;
    let mouseY = 0;

    const handleMouseMove = (e) => {
      const rect = container.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      mouseX = x;
      mouseY = y;
      targetRotationY = x * 0.45;
      targetRotationX = -y * 0.35;
    };

    window.addEventListener('mousemove', handleMouseMove);

    // Resize Handler
    const handleResize = () => {
      if (!container) return;
      const newWidth = container.clientWidth;
      const newHeight = container.clientHeight;
      camera.aspect = newWidth / newHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, newHeight);
    };

    window.addEventListener('resize', handleResize);

    // Animation Loop
    let animationFrameId;
    let clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const elapsedTime = clock.getElapsedTime();

      // Continuous slow rotation
      networkGroup.rotation.y += 0.0018;

      // Mouse Parallax Lerping
      networkGroup.rotation.y += (targetRotationY - networkGroup.rotation.y * 0.1) * 0.03;
      networkGroup.rotation.x += (targetRotationX - networkGroup.rotation.x) * 0.03;

      // Breathing effect
      const breath = 1.0 + Math.sin(elapsedTime * 1.2) * 0.025;
      coreMesh.scale.set(breath, breath, breath);
      innerCore.scale.set(breath * 1.1, breath * 1.1, breath * 1.1);

      // Threat node pulsing glow
      nodes.forEach((node) => {
        if (node.isSuspicious && node.mesh) {
          const pulse = 1.0 + Math.sin(elapsedTime * 4.5 + node.pulseOffset) * 0.35;
          node.mesh.scale.set(pulse, pulse, pulse);
        }
      });

      // Update traveling pulse signals
      pulses.forEach((p) => {
        p.progress += p.speed;
        if (p.progress >= 1) {
          p.progress = 0;
          // Randomize new pair occasionally
          const newPair = connectionPairs[Math.floor(Math.random() * connectionPairs.length)];
          if (newPair) {
            p.pair = newPair;
            p.p1 = newPair.p1;
            p.p2 = newPair.p2;
          }
        }
        p.mesh.position.lerpVectors(p.p1, p.p2, p.progress);
      });

      // Ambient particle gentle drift
      particles.rotation.y = elapsedTime * 0.015;

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('resize', handleResize);
      if (renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-[520px] md:h-[640px] flex items-center justify-center pointer-events-auto">
      {/* Background radial glow */}
      <div className="absolute inset-0 bg-radial-vignette pointer-events-none" />
      <div className="absolute w-72 h-72 rounded-full bg-[#A8FF00]/10 blur-[90px] pointer-events-none" />

      {/* Three.js canvas container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Floating HUD Telemetry Overlay */}
      <div className="absolute bottom-6 left-6 hidden sm:flex items-center gap-3 px-3 py-1.5 rounded-full glass-panel text-[11px] font-mono text-[#89938D]">
        <span className="w-2 h-2 rounded-full bg-[#A8FF00] animate-ping" />
        <span>TOPOLOGY: 85 NODES</span>
        <span className="text-[#3A453E]">|</span>
        <span className="text-[#A8FF00]">3 ANOMALOUS PATHWAYS</span>
        <span className="text-[#3A453E]">|</span>
        <span>LATENCY: 0.2ms</span>
      </div>

      <div className="absolute top-6 right-6 hidden sm:flex items-center gap-2 px-3 py-1 rounded border border-[#A8FF00]/20 bg-[#0A100D]/80 backdrop-blur text-[10px] font-mono text-[#A8FF00]">
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#FF3366] animate-pulse"></span>
        <span>LIVE HEURISTIC MESH</span>
      </div>
    </div>
  );
}

