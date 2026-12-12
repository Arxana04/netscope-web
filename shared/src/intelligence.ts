import { z } from 'zod';

export const identityVersion = 1 as const;
export const deviceKinds = ['desktop', 'laptop', 'smartphone', 'tablet', 'router', 'switch', 'access-point', 'printer',
  'smart-tv', 'console', 'iot', 'camera', 'server', 'virtual-machine', 'unknown'] as const;
export const deviceKindSchema = z.enum(deviceKinds);
export type DeviceKind = z.infer<typeof deviceKindSchema>;
export const evidenceSources = ['os-interface', 'neighbor-cache', 'arp', 'ipv6-nd', 'packet', 'dhcp', 'mdns', 'ssdp', 'ieee', 'fingerbank', 'router', 'nmap', 'p0f'] as const;
export const identityEvidenceSchema = z.object({
  source: z.enum(evidenceSources),
  field: z.enum(['address', 'hostname', 'mac-vendor', 'manufacturer', 'kind', 'family', 'model', 'os', 'service', 'dhcp-options', 'dhcp-vendor', 'tcp-fingerprint']),
  value: z.string().trim().min(1).max(180),
  basis: z.enum(['observation', 'heuristic', 'advertised', 'system']),
  firstSeen: z.number().finite(),
  lastSeen: z.number().finite(),
  detail: z.string().max(240).optional(),
}).strict();
export type IdentityEvidence = z.infer<typeof identityEvidenceSchema>;
export type EvidenceInput = Omit<IdentityEvidence, 'firstSeen' | 'lastSeen'>;
export type IdentityConfidence = 'verified' | 'high' | 'moderate' | 'low' | 'unknown';
export type IdentityClaim = { value: string; confidence: IdentityConfidence; sources: IdentityEvidence['source'][] };
export type DeviceIdentity = {
  version: typeof identityVersion;
  classification: DeviceKind;
  confidence: IdentityConfidence;
  manufacturer?: IdentityClaim;
  family?: IdentityClaim;
  model?: IdentityClaim;
  operatingSystem?: IdentityClaim;
  sources: IdentityEvidence['source'][];
  evidence: IdentityEvidence[];
  conflicts: { field: IdentityEvidence['field']; values: string[] }[];
  lastVerifiedAt: number | null;
};
export const deviceAnnotationSchema = z.object({
  label: z.string().trim().max(80).optional(),
  classification: deviceKindSchema.optional(),
  notes: z.string().trim().max(500).optional(),
}).strict();
export type DeviceAnnotation = z.infer<typeof deviceAnnotationSchema>;
export type EndpointKind = 'local' | 'gateway' | 'peer' | 'external' | 'multicast' | 'broadcast' | 'loopback' | 'unspecified' | 'unknown';
export type ObservationPoint = { version: 1; mode: 'endpoint' | 'mirrored' | 'gateway' | 'distributed'; interface: string; source: string };
export type SensorHealth = {
  version: 1; state: 'opening' | 'capturing' | 'paused' | 'stopped' | 'unavailable'; received: number | null;
  kernelDropped: number | null; interfaceDropped: number | null; queueDropped: number | null; at: number; detail?: string;
};
export type ApplicationClassification = {
  name: string; category: string; engine: string; confidence: IdentityConfidence; evidence: string[];
};
export type ProtocolEvent = {
  version: 1; id: string; engine: string; protocol: string; at: number; source?: string; destination?: string;
  sourcePort?: number; destinationPort?: number; detail: string; externalFlowId?: string; flowId?: string;
};
