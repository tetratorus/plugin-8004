# @elizaos/plugin-8004

ERC-8004 on-chain reputation and identity system plugin for ElizaOS autonomous agents.

## Overview

This plugin provides integration with the ERC-8004 standard for on-chain agent reputation and identity management. It enables agents to register their identity on-chain, manage their reputation scores, endorse other agents, and query reputation data.

## Features

- **Agent Registration**: Register agents in the ERC-8004 on-chain registry
- **Reputation Management**: Track and manage agent reputation scores
- **Agent Endorsement**: Endorse other agents to increase their reputation
- **Identity Verification**: Verify agent identities and check active status
- **Multi-chain Support**: Works with Base, Ethereum, and other EVM chains

## Installation

```bash
bun add @elizaos/plugin-8004
```

## Configuration

Set the following environment variables:

```bash
# Required
ERC8004_CONTRACT_ADDRESS=0x...  # ERC-8004 contract address

# Optional
ERC8004_RPC_URL=https://mainnet.base.org  # RPC endpoint
ERC8004_CHAIN_ID=8453  # Chain ID (8453 for Base mainnet)
ERC8004_PRIVATE_KEY=0x...  # Private key for write operations
```

### Supported Chains

- **Base Mainnet** (8453) - Default
- **Base Sepolia** (84532)
- **Ethereum Mainnet** (1)
- **Ethereum Sepolia** (11155111)

## Usage

### Basic Setup

```typescript
import { erc8004Plugin } from '@elizaos/plugin-8004';

const runtime = new AgentRuntime({
  plugins: [erc8004Plugin],
  // ... other config
});
```

### Using the Service

```typescript
import { ERC8004Service, ERC8004_SERVICE_NAME } from '@elizaos/plugin-8004';

// Get the service
const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);

// Register an agent
const result = await service.registerAgent({
  agentId: 'my-agent-id',
  name: 'My Agent',
  domain: 'example.com',
});

// Check reputation
const reputation = await service.getAgentReputation('my-agent-id');
console.log(`Reputation: ${service.formatReputation(reputation.score)}`);

// Get agent info
const agentInfo = await service.getAgentInfo('my-agent-id');
console.log(`Agent: ${agentInfo.name} - Active: ${agentInfo.active}`);

// Endorse another agent
await service.endorseAgent({
  agentId: 'target-agent-id',
  amount: BigInt(10),
});
```

## Actions

### REGISTER_AGENT_ERC8004

Registers the agent in the ERC-8004 on-chain registry.

**Example prompts:**
- "Register me on the blockchain"
- "Create my on-chain identity"

### CHECK_REPUTATION_ERC8004

Checks the agent's reputation score.

**Example prompts:**
- "What is my reputation?"
- "Check my on-chain reputation"

### ENDORSE_AGENT_ERC8004

Endorses another agent to increase their reputation.

**Example prompts:**
- "Endorse agent-123"
- "Vouch for agent-456"

## Providers

### REPUTATION_PROVIDER

Provides reputation context in agent prompts, including:
- Agent registration status
- Current reputation score
- Active/inactive status
- Last update timestamp
- Owner address

## Architecture

The plugin consists of:

1. **ERC8004Service**: Core service for blockchain interactions
2. **Actions**: User-facing actions for common operations
3. **Providers**: Context providers for reputation data
4. **Types**: TypeScript types and interfaces
5. **Constants**: Contract ABIs and configuration

## Development

### Build

```bash
bun run build
```

### Test

```bash
bun run test
```

### Format

```bash
bun run format
```

## ERC-8004 Contract ABI

The plugin includes support for the following ERC-8004 functions:

- `registerAgent(string agentId, string name, string domain)`
- `updateAgent(string agentId, string name, string domain)`
- `deactivateAgent(string agentId)`
- `getAgent(string agentId)` → AgentInfo
- `isAgentActive(string agentId)` → bool
- `getAgentReputation(string agentId)` → uint256
- `endorseAgent(string agentId, uint256 amount)`
- `reportAgent(string agentId, string reason)`

## Example Project

```typescript
import { AgentRuntime } from '@elizaos/core';
import { erc8004Plugin } from '@elizaos/plugin-8004';

const runtime = new AgentRuntime({
  plugins: [erc8004Plugin],
  character: {
    name: 'ReputationBot',
    // ... character config
  },
  settings: {
    ERC8004_CONTRACT_ADDRESS: process.env.ERC8004_CONTRACT_ADDRESS,
    ERC8004_PRIVATE_KEY: process.env.ERC8004_PRIVATE_KEY,
    ERC8004_CHAIN_ID: process.env.ERC8004_CHAIN_ID,
    // ... other settings
  },
});

await runtime.start();
```

## Security Considerations

- **Private Keys**: Never commit private keys to version control
- **Read-Only Mode**: Service works in read-only mode without a private key
- **Contract Validation**: Always verify contract addresses before use
- **Gas Costs**: Be aware of transaction costs on mainnet

## Related Projects

- [ElizaOS Core](https://github.com/elizaos/eliza)

## Contributing

Contributions are welcome! Please follow the ElizaOS contribution guidelines.

## License

MIT

