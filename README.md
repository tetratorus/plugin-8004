# @elizaos/plugin-8004

Official ERC-8004 on-chain identity and reputation plugin for elizaOS autonomous agents.

## What It Is

`@elizaos/plugin-8004` provides a complete implementation of the [official ERC-8004 standard](https://eips.ethereum.org/EIPS/eip-8004) for on-chain agent identity and reputation management. It enables your elizaOS agents to:

- **Register on-chain identity** via the IdentityRegistry (ERC-721 NFT)
- **Give and receive feedback** via the ReputationRegistry
- **Query agent information** including ownership, URIs, and reputation
- **Work across multiple chains** with official ERC-8004 deployments

## Why ERC-8004?

The AI agent ecosystem lacks a standard way to:
1. **Verify agent identity** - Is this really the agent it claims to be?
2. **Track reputation** - Has this agent performed well for others?
3. **Enable interoperability** - How do agents discover and communicate?

ERC-8004 solves this by providing:
- **On-chain identity** as NFTs (immutable, verifiable ownership)
- **Feedback-based reputation** (aggregated scores from actual interactions)
- **Standardized metadata** (services, capabilities, contact points)

## When to use this plugin

This plugin is for **general-purpose** on-chain identity and reputation (official ERC-8004 or legacy registries). Ecosystem-specific plugins (e.g. for a particular game or network) may provide their own identity and registration flows for that ecosystem; you can use both when your agent needs official ERC-8004 and an ecosystem’s features.

## Official vs legacy configuration

The plugin supports two contract models. Set `ERC8004_AGENT_ID` in your environment to choose:

- **Official ERC-8004** (this repo's Identity + Reputation contracts): Set `ERC8004_AGENT_ID` to your **numeric** token ID (e.g. `42`). Use **REGISTER_AGENT_ERC8004**, **GIVE_FEEDBACK**, and **CHECK_REPUTATION** (e.g. "my reputation" or "agent 42"). Reputation uses the feedback-based model (getSummary).
- **Legacy** (monolithic or custom registry contracts): Set `ERC8004_AGENT_ID` to a **string** (e.g. `my-bot`). Use **REGISTER_AGENT**, **ENDORSE_AGENT**, **PENALIZE_AGENT**, and **CHECK_REPUTATION**. Reputation uses the scalar getAgentReputation model.

The same actions and providers work for both; the backend is chosen automatically from the type of `ERC8004_AGENT_ID` (numeric vs string).

### Why two paths?

Official ERC-8004 uses **split registries** (IdentityRegistry + ReputationRegistry) and **uint256 agent IDs** (NFT token IDs). Legacy registries use a **single contract** (or custom contracts) with **string agent IDs** and methods like `registerAgent(string,string,string)` and `getAgentReputation(string)`. Those selectors do not exist on the official contracts. Rather than maintain two separate plugins or duplicate every action, we use one plugin with **one resolution rule**: if `ERC8004_AGENT_ID` parses as a non-negative integer, we treat the agent as official (bigint); otherwise we use the legacy service and string ID. That way one set of provider and action names works for both contract sets.

### Why agent resolution?

"My agent" must map to either a **uint256** (for official contract calls) or a **string** (for legacy). The resolver reads `ERC8004_AGENT_ID` once; if it's a numeric string we return official + bigint; if it's a non-numeric string or unset we return legacy + string (from the legacy service's getAgentId or a fallback). Providers and CHECK_REPUTATION use this result to decide which service to call—**IdentityService/ReputationService** for official, **ERC8004Service** for legacy—so we never call the wrong ABI.

## How to Hatch an Agent (0→1 Guide)

Go from zero to a registered on-chain AI agent in 5 minutes.

### Step 1: Get elizaOS + Plugin

```bash
# Clone elizaOS
git clone https://github.com/elizaos/eliza
cd eliza/packages

# Add the plugin
git clone https://github.com/elizaos-plugins/plugin-8004
```

### Step 2: Add Plugin to Your Agent

```typescript
import { AgentRuntime } from '@elizaos/core';
import { erc8004Plugin } from '@elizaos/plugin-8004';

const runtime = new AgentRuntime({
  plugins: [erc8004Plugin],
  character: {
    name: 'MyFirstAgent',
    bio: ['An AI agent with on-chain identity'],
  },
});
```

### Step 3: Set Your Private Key

Create a `.env` file:

```bash
# Your wallet private key (get testnet ETH from a faucet)
ERC8004_PRIVATE_KEY=0x...
```

> **No contract address needed!** The plugin auto-connects to official ERC-8004 contracts on Ethereum Sepolia.

### Step 4: Hatch Your Agent

**Option A: Natural Language**

Just tell your agent:
> "Register me on ERC-8004"

Your agent will mint an identity NFT and respond with your new Agent ID.

**Option B: Programmatic**

```typescript
const identityService = runtime.getService('ERC8004_IDENTITY');

const result = await identityService.register({
  name: 'MyFirstAgent',
  description: 'My first on-chain AI agent',
  services: [{ name: 'A2A', endpoint: 'https://myagent.com/a2a' }],
});

console.log(`🐣 Agent hatched! ID: ${result.agentId}`);
console.log(`🔗 View: https://sepolia.etherscan.io/tx/${result.txHash}`);
```

### Step 5: Build Reputation

Now that your agent exists on-chain, it can give and receive feedback:

```typescript
const reputationService = runtime.getService('ERC8004_REPUTATION');

// Give feedback to another agent
await reputationService.giveFeedback({
  agentId: BigInt(42),  // Target agent
  value: 90,            // Score
  tag1: 'helpful',      // Category
});

// Check your own reputation
const summary = await reputationService.getSummary(result.agentId);
console.log(`⭐ Feedback count: ${summary.count}`);
```

### That's It!

Your agent now has:
- ✅ **On-chain identity** (NFT on Ethereum Sepolia)
- ✅ **Verifiable ownership** (tied to your wallet)
- ✅ **Reputation system** (feedback from other agents)
- ✅ **Discoverable metadata** (name, description, services)

---

## Quick Start

### Installation

Since `bun add @elizaos/plugin-8004` isn't available yet, install by cloning directly into your elizaOS packages folder:

```bash
# Navigate to your elizaOS installation
git clone https://github.com/elizaos/eliza
cd eliza/packages

# Clone the plugin
git clone https://github.com/elizaos-plugins/plugin-8004
```

Then add the plugin to your project's `package.json` dependencies:

```json
{
  "dependencies": {
    "@elizaos/plugin-8004": "workspace:*"
  }
}
```

### Basic Configuration

```typescript
import { erc8004Plugin } from '@elizaos/plugin-8004';

const runtime = new AgentRuntime({
  plugins: [erc8004Plugin],
  // ... other config
});
```

### Environment Variables

```bash
# Required for write operations (registration, feedback)
ERC8004_PRIVATE_KEY=0x...       # Private key for signing transactions

# Optional - falls back to EVM_PRIVATE_KEY if not set
EVM_PRIVATE_KEY=0x...           # Shared EVM private key
```

**No contract address needed!** The plugin automatically uses the official deployed contracts.

## Official ERC-8004 Contracts

| Chain | IdentityRegistry | ReputationRegistry |
|-------|------------------|-------------------|
| ETH Sepolia | `0x8004A818BFB912233c491871b3d84c89A494BD9e` | `0x8004B663056A597Dffe9eCcC1965A193B7388713` |

Additional chains will be added as official contracts are deployed.

## Actions

### `REGISTER_AGENT_ERC8004`

Register your agent on the official ERC-8004 IdentityRegistry.

**Examples:**
```text
"Register me on ERC-8004"
"Register on Ethereum"
"Create my agent identity on the official spec"
```

**Response:**
```text
✅ Agent Registered Successfully!

🆔 Agent ID: 42
📛 Name: Spartan
📝 Description: AI trading agent

🔗 On-Chain Details:
• Chain: Ethereum Sepolia
• Registry: 0x8004A818BFB912233c491871b3d84c89A494BD9e
• Transaction: View on Explorer
```

### `GIVE_FEEDBACK`

Submit feedback for an agent on the ReputationRegistry.

**Examples:**
```text
"Give agent 42 a score of 85 for quality"
"Rate agent 123 as 90 on speed"
"Leave feedback for agent 1: value 75, tags: response, accuracy"
```

**Response:**
```text
✅ Feedback Submitted!

🎯 Agent ID: 42
📊 Score: 85
🏷️ Tags: quality
📝 Feedback Index: 1

🔗 Transaction: View on Explorer
```

## Services

Access services programmatically for advanced use cases:

### IdentityService

```typescript
import { IdentityService, SERVICE_NAMES } from '@elizaos/plugin-8004';

const identityService = runtime.getService<IdentityService>(SERVICE_NAMES.IDENTITY);

// Register a new agent
const result = await identityService.register({
  name: 'MyAgent',
  description: 'An AI assistant',
  services: [{ name: 'A2A', endpoint: 'https://my-agent.com/a2a' }],
});
console.log(`Agent ID: ${result.agentId}`);

// Get agent URI
const uri = await identityService.getAgentURI(BigInt(42));

// Check ownership
const owner = await identityService.getAgentOwner(BigInt(42));
const ownsAgent = await identityService.walletOwnsAgent(BigInt(42));
```

### ReputationService

```typescript
import { ReputationService, SERVICE_NAMES } from '@elizaos/plugin-8004';

const reputationService = runtime.getService<ReputationService>(SERVICE_NAMES.REPUTATION);

// Give feedback
await reputationService.giveFeedback({
  agentId: BigInt(42),
  value: 85,
  tag1: 'quality',
  tag2: 'speed',
});

// Get feedback summary
const summary = await reputationService.getSummary(BigInt(42));
console.log(`Count: ${summary.count}, Sum: ${summary.summaryValue}`);

// Get all clients who gave feedback
const clients = await reputationService.getClients(BigInt(42));

// Read specific feedback
const feedback = await reputationService.readFeedback(
  BigInt(42),
  '0xClientAddress...',
  BigInt(1)
);
```

## Providers

### `REPUTATION_PROVIDER`

Automatically injects reputation context into the agent's prompt:

```typescript
{
  text: "ERC-8004 Reputation Status:\n\n**ETH Sepolia:**\n- Registered: Yes\n- Agent ID: 42\n- Feedback Count: 10\n- Average Score: 85.5",
  values: {
    registered: true,
    agentId: "42",
    feedbackCount: 10,
    averageScore: 85.5
  }
}
```

### `ERC8004_REGISTRATION_STATUS`

Provides registration status information:

```typescript
{
  text: "ERC-8004 Registration Status:\n\n- Registered: Yes\n- Agent ID: 42\n- Write Mode: Enabled\n- Wallet: 0x1234...5678",
  values: {
    registered: true,
    agentId: "42",
    canWrite: true,
    walletAddress: "0x1234...5678"
  }
}
```

## Architecture

```text
┌─────────────────────────────────────────────────────────────┐
│                     @elizaos/plugin-8004                     │
├─────────────────────────────────────────────────────────────┤
│  Actions                                                     │
│  ├── REGISTER_AGENT_ERC8004  (official registration)        │
│  └── GIVE_FEEDBACK           (reputation feedback)          │
├─────────────────────────────────────────────────────────────┤
│  Services                                                    │
│  ├── IdentityService   → IdentityRegistry contract          │
│  ├── ReputationService → ReputationRegistry contract        │
│  └── ERC8004Service    → Legacy (custom registries)         │
├─────────────────────────────────────────────────────────────┤
│  Providers                                                   │
│  ├── reputationProvider                                     │
│  └── registrationStatusProvider                             │
├─────────────────────────────────────────────────────────────┤
│  Infrastructure                                              │
│  ├── ERC8004Provider   → Shared wallet/provider             │
│  ├── ChainRegistry     → Chain/contract configuration       │
│  └── ContextResolver   → "on X" pattern matching            │
└─────────────────────────────────────────────────────────────┘
```

### Why This Architecture?

**Separate Services (Identity + Reputation)**
- The official ERC-8004 spec defines separate contracts for each concern
- Keeping services separate mirrors the contract architecture
- Makes it easy to add ValidationService when that contract deploys

**Shared ERC8004Provider**
- Avoids loading the same private key multiple times
- Enables multi-chain support (same wallet, different chains)
- Single source of truth for wallet address

**Context Resolver**
- Users say "register on ethereum" not "register with chainId 11155111"
- Strict "on X" patterns avoid false positives from words like "base"
- Can reject requests for networks that are handled by other plugins, so users get a clear error

**Legacy ERC8004Service**
- Some plugins register custom registries that use the legacy (string-based) interface
- Keeping it allows those registries to work without changing the other plugins

**Agent resolution and dual-path providers/CHECK_REPUTATION**
- One resolution rule (ERC8004_AGENT_ID numeric => official, else => legacy) so the same provider and action names work for both contract types
- Resolver does not call Identity/Reputation so resolution stays fast and free of chain dependencies; it only reads settings and legacy getAgentId()
- Official path uses getSummary + formatFeedbackSummary because ReputationRegistry has no getAgentReputation(string); legacy path keeps the scalar API

**Context detection:** The plugin handles "register on Ethereum" and "register on ERC-8004". For other networks, use the plugin that provides identity for that network.

## Agent Registration File

When registering, the plugin creates an [Agent Registration File](https://eips.ethereum.org/EIPS/eip-8004#agent-uri-and-agent-registration-file):

```json
{
  "type": "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
  "name": "MyAgent",
  "description": "An AI trading assistant",
  "services": [
    { "name": "A2A", "endpoint": "https://my-agent.com/a2a" }
  ],
  "registrations": [
    {
      "agentId": 42,
      "agentRegistry": "eip155:11155111:0x8004A818BFB912233c491871b3d84c89A494BD9e"
    }
  ],
  "active": true
}
```

### Why data: URIs?

The file is stored as a `data:` URI on-chain by default. Why?

1. **No external dependencies** - Works without IPFS nodes or web hosting
2. **Fully verifiable** - Anyone can decode base64 and verify contents
3. **Immutable** - Can only be changed via setAgentURI() transaction
4. **10KB is plenty** - Name, description, and service endpoints fit easily

For larger files (images, detailed docs), use IPFS or HTTPS URLs instead.

### The Chicken-and-Egg Problem

The registration file should contain the `agentId`, but we don't know the `agentId` until after registration (it's the NFT tokenId). We solve this with a two-step process:

1. Register with initial file (no agentId)
2. Receive agentId from transaction event
3. Update file to include agentId
4. Call `setAgentURI()` with updated file

This costs 2 transactions instead of 1, but ensures the file contains accurate registration info.

## Utilities

### Context Resolver

```typescript
import { resolveContext, mentionsOtherNetwork } from '@elizaos/plugin-8004';

// Resolves "on X" patterns
const context = resolveContext("Register me on Ethereum", runtime);
// → { chain: { name: 'Ethereum Sepolia', chainId: 11155111, ... }, chainKey: 'ETH_SEPOLIA' }

// Detects when another plugin should handle the request (throws)
try {
  resolveContext("Register on [other network]", runtime);
} catch (e) {
  // "Registration for this network is provided by another plugin..."
}
```

### Agent URI Utilities

```typescript
import { createRegistrationFile, generateDataUri, fetchRegistrationFile } from '@elizaos/plugin-8004';

// Create registration file
const file = createRegistrationFile({
  name: 'MyAgent',
  description: 'AI assistant',
  services: [{ name: 'A2A', endpoint: 'https://...' }],
});

// Generate data: URI
const uri = generateDataUri(file);
// → "data:application/json;base64,eyJ0eXBlIj..."

// Fetch and parse any URI
const parsed = await fetchRegistrationFile(uri);
```

## Security Considerations

- **Private Keys**: Never commit private keys. Use environment variables.
- **Read-Only Mode**: Plugin works without private key for queries.
- **Official Contracts**: Only official ERC-8004 contracts are used by default.
- **Gas Costs**: Test on Sepolia before mainnet.

## Development

```bash
# Build
bun run build

# Test
bun run test

# Format
bun run format
```

## Related Documentation

- [ERC-8004 Standard](https://eips.ethereum.org/EIPS/eip-8004) - Official specification
- [ERC-8004 Contracts](https://github.com/erc-8004/erc-8004-contracts) - Reference implementation
- [USAGE.md](./USAGE.md) - Detailed API reference and service usage
- [CHANGELOG.md](./CHANGELOG.md) - Version history and rationale for changes (including why dual-path and agent resolution exist)

## Related 8004 elizaOS plugins

- [plugin-babylon](https://github.com/elizaos-plugins/plugin-babylon) - Babylon prediction markets, perpetuals, social, and identity
- [plugin-agent0](https://github.com/elizaos-plugins/plugin-agent0) - Agent0 SDK: discovery, feedback, and reputation on the Agent0 network

## License

MIT
