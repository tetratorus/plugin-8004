/**
 * ERC-8004 Services
 * 
 * Services for interacting with official ERC-8004 contracts:
 * - IdentityService - IdentityRegistry (agent registration, NFT management)
 * - ReputationService - ReputationRegistry (feedback system)
 * - ValidationService - ValidationRegistry (TEE/zkML validation) [Phase 4]
 */

export { IdentityService } from './identity-service';
export { ReputationService } from './reputation-service';
export { DiscoveryService } from './discovery-service';
export { SERVICE_NAMES } from '../types';
