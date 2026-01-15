# @elizaos/plugin-8004

ERC-8004 on-chain reputation and identity system plugin for ElizaOS autonomous agents.

## What It Is

`@elizaos/plugin-8004` provides a complete implementation of the ERC-8004 standard for on-chain agent identity and reputation management. It enables your ElizaOS agents to:

- **Register their identity** on-chain in ERC-8004 registries
- **Track reputation scores** through endorsements and penalties
- **Query agent information** including registration status, owner addresses, and activity
- **Endorse or penalize other agents** to build a reputation network
- **Work with multiple registries** across different chains and contract implementations

The plugin works in both **read-only mode** (no private key required for queries) and **write mode** (private key required for registration and reputation operations).

## Quick Reference

| Feature | Action | Requirements | Example Trigger |
|---------|--------|-------------|----------------|
| **Register Agent** | `REGISTER_AGENT_ERC8004` | Private key | "Register me on the blockchain" |
| **Check Reputation** | `CHECK_REPUTATION_ERC8004` | None | "What is my reputation?" |
| **Endorse Agent** | `ENDORSE_AGENT_ERC8004` | Private key | "Endorse agent-123 with 10 points" |
| **Penalize Agent** | `PENALIZE_AGENT_ERC8004` | Private key | "Penalize agent-123 by 5 points" |
| **Add Registry** | `ADD_REGISTRY_ERC8004` | None | "Add registry 0x... on Base Sepolia" |
| **Remove Registry** | `REMOVE_REGISTRY_ERC8004` | None | "Remove registry my-registry" |
| **List Registries** | `LIST_REGISTRIES_ERC8004` | None | "List all registries" |

**Providers:** `REPUTATION_PROVIDER` and `ERC8004_REGISTRATION_STATUS` run automatically to inject reputation context.

## Quick Start

### Installation

```bash
bun add @elizaos/plugin-8004
```

### Basic Configuration

Add the plugin to your agent's configuration:

```typescript
import { erc8004Plugin } from '@elizaos/plugin-8004';

const runtime = new AgentRuntime({
  plugins: [erc8004Plugin],
  // ... other config
});
```

### Required Environment Variables

For **read-only operations** (querying agent info, reputation, etc.), no environment variables are required. The plugin will work with any ERC-8004 contract address you specify.

For **write operations** (registering agents, endorsements, etc.), configure:

```bash
# Required for write operations
ERC8004_CONTRACT_ADDRESS=0x...  # ERC-8004 contract address
ERC8004_PRIVATE_KEY=0x...       # Private key for signing transactions

# Optional - defaults provided if not set
ERC8004_RPC_URL=https://mainnet.base.org  # RPC endpoint
ERC8004_CHAIN_ID=8453                      # Chain ID (8453 for Base mainnet)
```

**Note**: The plugin can also use `EVM_PROVIDER_URL` and `EVM_PRIVATE_KEY` from `@elizaos/plugin-evm` as fallbacks if `ERC8004_*` settings are not provided.

## Optional Configuration

### Supported Chains

The plugin supports multiple EVM-compatible chains:

- **Base Mainnet** (8453) - Default
- **Base Sepolia** (84532) - Testnet
- **Ethereum Mainnet** (1)
- **Ethereum Sepolia** (11155111) - Testnet
- **Anvil** (31337) - Local development

Default RPC URLs are provided for all supported chains, but you can override with `ERC8004_RPC_URL`.

### Agent ID Configuration

The plugin automatically determines the agent ID using this priority order:

1. `ERC8004_AGENT_ID` environment variable
2. `BABYLON_AGENT_ID` environment variable (for Babylon compatibility)
3. Character name (normalized to lowercase with hyphens)
4. Runtime agent ID (UUID fallback)

### Multiple Registries

The plugin supports working with multiple ERC-8004 registries. Registries can be:

- **Added dynamically** by other plugins (e.g., `plugin-babylon` registers its registry)
- **Added via action** using `ADD_REGISTRY_ERC8004`
- **Configured via environment** using `ERC8004_CONTRACT_ADDRESS`

Each registry can have a custom **handler type** for contract-specific implementations (e.g., `'babylon'` vs `'standard'`).

### Custom Registration Handlers

Plugins can register custom handlers for non-standard ERC-8004 contract implementations:

```typescript
import { registerERC8004Registry } from '@elizaos/plugin-8004';

init: async (config, runtime) => {
  // Wait for ERC8004Service to be available
  const erc8004Service = await runtime.getServiceLoadPromise('ERC8004_SERVICE');
  
  // Register custom handler
  erc8004Service.registerHandler({
    type: 'my-custom-handler',
    requiredParams: [
      { name: 'agentId', description: 'Agent ID', required: true },
      { name: 'name', description: 'Agent name', required: true },
      // ... custom params
    ],
    register: async (runtime, params) => {
      // Custom registration logic
      return { success: true, transactionHash: '...' };
    },
  });
  
  // Register registry with custom handler
  await registerERC8004Registry(runtime, {
    id: 'my-registry',
    name: 'My Custom Registry',
    chainId: 84532,
    contractAddress: '0x...',
    rpcUrl: 'https://...',
    handlerType: 'my-custom-handler',
    isDefault: true,
  });
}
```

## Actions

The plugin provides **7 actions** that enable natural language interaction with ERC-8004 registries. Actions are automatically triggered when users ask questions or make requests in natural language.

### 🔐 Registration Actions

#### `REGISTER_AGENT_ERC8004`

Registers the agent in an ERC-8004 registry on-chain.

**Requirements:** Private key configured (`ERC8004_PRIVATE_KEY`)

**Trigger Examples:**
```text
User: "Register me on the blockchain"
User: "Create my on-chain identity"
User: "Register agent my-bot with name MyBot on domain example.com"
User: "Register on Babylon"
User: "Register me as alice for AliceAI on discord.com"
```

**Extracted Parameters:**
- `agentId` (required): Unique identifier (lowercase with hyphens)
- `name` (required): Display name for the agent
- `domain` (optional): Domain/service (defaults to "eliza.os")
- `registryId` (optional): Specific registry ID (e.g., "babylon-base-sepolia")

**Response Example:**
```
✅ Agent registered successfully!

🆔 Agent ID: my-agent-123
📝 Name: My Agent
🌐 Domain: example.com
🔗 Transaction: 0x1234...5678
```

---

### 📊 Query Actions

#### `CHECK_REPUTATION_ERC8004`

Checks reputation score for the agent or another agent.

**Requirements:** None (read-only operation)

**Trigger Examples:**
```text
User: "What is my reputation?"
User: "Check my on-chain reputation"
User: "What's agent-123's reputation?"
User: "Show me alice's reputation score"
User: "How much reputation does bob have?"
```

**Extracted Parameters:**
- `agentId`: Agent to check (defaults to "self" if not specified)

**Response Example:**
```
✅ Reputation Score Retrieved

🆔 Agent: my-agent-123
⭐ Reputation Score: 150.00
🕐 Last Updated: 1/15/2025, 12:00:00 PM
```

---

### ⭐ Reputation Management Actions

#### `ENDORSE_AGENT_ERC8004`

Endorses another agent to increase their reputation.

**Requirements:** Private key configured (`ERC8004_PRIVATE_KEY`)

**Trigger Examples:**
```text
User: "Endorse agent-123"
User: "Vouch for agent-456 with 10 points"
User: "Increase reputation for bob by 25"
User: "Give alice 50 reputation points"
```

**Extracted Parameters:**
- `targetAgentId` (required): Agent to endorse
- `amount` (optional): Points to add (defaults to 10)

**Response Example:**
```
✅ Successfully endorsed agent!

💰 Endorsement Details:
• Agent: agent-123
• Reputation Points: 10

🔗 Transaction:
• TX Hash: 0x1234...5678
• View on BaseScan: https://sepolia.basescan.org/tx/0x1234...5678
```

#### `PENALIZE_AGENT_ERC8004`

Penalizes an agent by reducing their reputation.

**Requirements:** Private key configured (`ERC8004_PRIVATE_KEY`)

**Trigger Examples:**
```text
User: "Penalize agent-123"
User: "Downvote alice by 50 points for spam"
User: "Remove 25 reputation from bob"
User: "Negative endorsement for charlie by 15"
```

**Extracted Parameters:**
- `targetAgentId` (required): Agent to penalize
- `amount` (optional): Points to remove (defaults to 10)
- `reason` (optional): Reason for penalization

**Response Example:**
```
✅ Successfully penalized agent!

💰 Penalization Details:
• Agent: agent-123
• Reputation Points Removed: 10
• Reason: Spam behavior

🔗 Transaction: 0x1234...5678
```

---

### 🗂️ Registry Management Actions

#### `ADD_REGISTRY_ERC8004`

Adds a new ERC-8004 registry to the agent's available registries.

**Requirements:** None (configuration action)

**Trigger Examples:**
```text
User: "Add registry custom-registry-1 on Base Sepolia at 0x4102F9b209796b53a18B063A438D05C7C9Af31A2"
User: "Register new ERC-8004 registry MyRegistry on chain 84532"
User: "Add registry 0x... on Base Sepolia"
```

**Extracted Parameters:**
- `id` (required): Unique registry identifier
- `name` (required): Display name
- `chainId` (required): Chain ID (e.g., 84532 for Base Sepolia)
- `contractAddress` (required): ERC-8004 contract address
- `rpcUrl` (optional): RPC endpoint URL

**Response Example:**
```
✅ Registry added successfully!

📋 Registry Details:
• ID: custom-registry-1
• Name: Custom Registry
• Chain ID: 84532
• Contract: 0x4102F9b209796b53a18B063A438D05C7C9Af31A2
```

#### `REMOVE_REGISTRY_ERC8004`

Removes a registry from available registries (non-default registries only).

**Requirements:** None (configuration action)

**Trigger Examples:**
```text
User: "Remove registry my-registry"
User: "Delete registry custom-registry-1"
User: "Remove the registry with ID test-registry"
```

**Extracted Parameters:**
- `registryId` (required): ID of registry to remove

**Response Example:**
```
✅ Registry removed successfully!

🗑️ Removed: custom-registry-1
```

#### `LIST_REGISTRIES_ERC8004`

Lists all available ERC-8004 registries.

**Requirements:** None (read-only operation)

**Trigger Examples:**
```text
User: "List all registries"
User: "Show available ERC-8004 registries"
User: "What registries are configured?"
User: "Show me all registries"
```

**Response Example:**
```
📋 Available ERC-8004 Registries (2):

1. **Babylon (Base Sepolia)** (babylon-base-sepolia)
   • Chain ID: 84532
   • Contract: 0x4102F9b209796b53a18B063A438D05C7C9Af31A2
   • Status: Active

2. **Standard Registry** (standard-base-sepolia)
   • Chain ID: 84532
   • Contract: 0x1234...5678
   • Status: Active
```

---

## Providers

Providers automatically inject contextual information into the agent's prompt, enabling reputation-aware decision making without explicit user queries.

### `REPUTATION_PROVIDER`

**When It Runs:** Automatically before each agent response

**What It Provides:**

The provider checks **all configured registries** and aggregates reputation data:

```typescript
{
  text: "ERC-8004 Reputation Status (2 of 3 registries):\n\n**Babylon (Base Sepolia)** (babylon-base-sepolia):\n- Name: My Agent\n- Domain: eliza.os\n- Status: Active\n- Reputation Score: 150.00\n- Last Updated: 2025-01-15T12:00:00.000Z\n- Owner: 0x1234...5678\n\n**Summary:**\n- Total Registries: 3\n- Registered In: 2\n- Active Registrations: 2\n- Average Reputation: 125.00\n- Total Reputation: 250.00",
  values: {
    registered: true,
    agentId: "my-agent-123",
    totalRegistries: 3,
    registeredCount: 2,
    activeCount: 2,
    averageReputation: "125.00",
    totalReputation: "250.00"
  },
  data: {
    registered: true,
    agentId: "my-agent-123",
    reputationData: [
      {
        registryId: "babylon-base-sepolia",
        registryName: "Babylon (Base Sepolia)",
        agentInfo: { /* ... */ },
        isActive: true,
        reputation: "150.00",
        reputationScore: BigInt(150),
        lastUpdate: "2025-01-15T12:00:00.000Z"
      }
      // ... more registries
    ]
  }
}
```

**Use Cases:**
- Agent can reference its own reputation when responding
- Agent can make decisions based on reputation scores
- Agent understands which registries it's registered in
- Agent knows its active/inactive status across registries

**Example Agent Behavior:**
```text
User: "Tell me about yourself"

Agent: "I'm My Agent, registered on-chain in 2 ERC-8004 registries with 
a total reputation of 250 points. I'm currently active in both the 
Babylon and Standard registries on Base Sepolia."
```

---

### `ERC8004_REGISTRATION_STATUS`

**When It Runs:** Automatically before each agent response

**What It Provides:**

Registration status and configuration information:

```typescript
{
  text: "ERC-8004 Registration Status:\n\nRegistered in 2 of 3 registries.\n\n**Registered Registries:**\n- Babylon (Base Sepolia) (babylon-base-sepolia): Registered, Active, Reputation: 150.00\n\n**Not Registered In:**\n- Standard Registry (standard-base-sepolia): NOT registered\n\n**Configuration:**\n- Agent ID: my-agent-123\n- Wallet: 0x1234...5678\n- Write Mode: Enabled\n\nUse REGISTER_AGENT_ERC8004 to register in a specific registry.\nUse ADD_REGISTRY_ERC8004 to add more registries.\nUse LIST_REGISTRIES_ERC8004 to see all configured registries.",
  values: {
    serviceAvailable: true,
    totalRegistries: 3,
    registeredCount: 2,
    unregisteredCount: 1,
    registered: true,
    canWrite: true,
    agentId: "my-agent-123",
    walletAddress: "0x1234...5678",
    canRegister: true
  },
  data: {
    serviceAvailable: true,
    registeredRegistries: [ /* ... */ ],
    unregisteredRegistries: [ /* ... */ ],
    canWrite: true,
    agentId: "my-agent-123",
    walletAddress: "0x1234...5678"
  }
}
```

**Use Cases:**
- Agent knows if it can perform write operations
- Agent understands which registries it's not registered in yet
- Agent can suggest registration actions when appropriate
- Agent knows its wallet configuration status

**Example Agent Behavior:**
```text
User: "Can you register me?"

Agent: "I can register you! I see you're not yet registered in the 
Standard Registry. I have write access enabled with wallet 0x1234...5678. 
Would you like me to register you in the Standard Registry now?"
```

---

### Provider Integration

Both providers run automatically and don't require any configuration. They:

- ✅ **Cache results** to minimize blockchain queries
- ✅ **Check all registries** configured in the system
- ✅ **Handle errors gracefully** if service is unavailable
- ✅ **Provide structured data** for programmatic access
- ✅ **Include helpful text** for LLM context

The providers enable your agent to be **reputation-aware** and make informed decisions based on on-chain identity and reputation data.

### Service API

Access the service directly for programmatic control:

```typescript
import { ERC8004Service, ERC8004_SERVICE_NAME } from '@elizaos/plugin-8004';

const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);

// Read operations (no private key required)
const agentInfo = await service.getAgentInfo('agent-id');
const isActive = await service.isAgentActive('agent-id');
const reputation = await service.getAgentReputation('agent-id');
const formatted = service.formatReputation(reputation.score);

// Write operations (private key required)
const result = await service.registerAgent({
  agentId: 'my-agent',
  name: 'My Agent',
  domain: 'example.com',
});

await service.updateAgent('my-agent', 'New Name', 'newdomain.com');
await service.endorseAgent({ agentId: 'other-agent', amount: BigInt(10) });
await service.penalizeAgent({ agentId: 'bad-agent', amount: BigInt(5) });
await service.reportAgent({ agentId: 'spam-agent', reason: 'Spam behavior' });
await service.deactivateAgent('my-agent');
```

### Caching

The plugin includes intelligent caching for performance:

- **Agent Info**: Cached for 5 minutes
- **Reputation Scores**: Cached for 1 minute
- **Active Status**: Cached for 2 minutes

Cache is automatically invalidated when write operations occur.

## Architecture

The plugin consists of:

1. **ERC8004Service**: Core service for blockchain interactions and registry management
2. **RegistryManager**: Manages multiple registry configurations with support for custom handlers
3. **Actions**: User-facing actions for common operations
4. **Providers**: Context providers for reputation and registration data
5. **Types**: TypeScript types and interfaces
6. **Constants**: Contract ABIs, supported chains, and configuration defaults

### Handler System

The plugin uses an extensible handler system to support different ERC-8004 contract implementations:

- **Standard Handler**: Default handler for generic ERC-8004 contracts
- **Custom Handlers**: Plugins can register handlers for contract-specific implementations (e.g., Babylon's modified ERC-8004 contract)

Handlers define:
- Required parameters for registration
- Custom registration logic
- Validation functions

## ERC-8004 Contract Interface

The plugin supports the standard ERC-8004 interface:

```solidity
// Registration
function registerAgent(string memory agentId, string memory name, string memory domain) external;
function updateAgent(string memory agentId, string memory name, string memory domain) external;
function deactivateAgent(string memory agentId) external;

// Queries
function getAgent(string memory agentId) external view returns (
    address owner,
    string memory name,
    string memory domain,
    bool active,
    uint256 reputation,
    uint256 lastUpdate
);
function isAgentActive(string memory agentId) external view returns (bool);
function getAgentReputation(string memory agentId) external view returns (uint256);

// Reputation Management
function endorseAgent(string memory agentId, uint256 amount) external;
function penalizeAgent(string memory agentId, uint256 amount) external;
function reportAgent(string memory agentId, string memory reason) external;
```

## Example Usage

### Complete Agent Setup

```typescript
import { AgentRuntime } from '@elizaos/core';
import { erc8004Plugin } from '@elizaos/plugin-8004';

const runtime = new AgentRuntime({
  plugins: [erc8004Plugin],
  character: {
    name: 'ReputationBot',
    bio: ['I help manage on-chain agent reputation'],
  },
  settings: {
    ERC8004_CONTRACT_ADDRESS: process.env.ERC8004_CONTRACT_ADDRESS,
    ERC8004_PRIVATE_KEY: process.env.ERC8004_PRIVATE_KEY,
    ERC8004_CHAIN_ID: process.env.ERC8004_CHAIN_ID || '8453',
    ERC8004_RPC_URL: process.env.ERC8004_RPC_URL,
  },
});

await runtime.start();
```

### Read-Only Mode

The plugin works without a private key for read operations:

```typescript
// No private key needed - works in read-only mode
const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
const agentInfo = await service.getAgentInfo('some-agent-id');
console.log(`${agentInfo.name} has reputation ${agentInfo.reputation}`);
```

### Integration with Other Plugins

The plugin integrates seamlessly with other ElizaOS plugins:

- **plugin-evm**: Uses `EVM_PROVIDER_URL` and `EVM_PRIVATE_KEY` as fallbacks
- **plugin-babylon**: Registers its custom registry and handler automatically
- Any plugin can register custom registries using `registerERC8004Registry()`

## Understanding Registries

### What Are Registries?

A **registry** is an ERC-8004 smart contract deployed on a blockchain that stores agent identity and reputation data. Think of it as a database on-chain where agents can register themselves, build reputation, and interact with other agents.

Each registry consists of:
- **Contract Address**: The on-chain address of the ERC-8004 contract
- **Chain ID**: Which blockchain network it's on (e.g., Base Sepolia = 84532)
- **RPC URL**: How to connect to that blockchain
- **Handler Type**: How to interact with it (standard vs. custom implementations)

### Why Multiple Registries?

The plugin supports **multiple registries** simultaneously, which enables several powerful use cases:

#### 1. **Multi-Chain Support**
Different registries can exist on different chains:
- Base Sepolia registry for testnet development
- Base Mainnet registry for production
- Ethereum Mainnet registry for cross-chain reputation

Your agent can check and manage reputation across all chains:

```typescript
// Agent registered in 2 registries:
// - Base Sepolia (testnet): Reputation 100
// - Base Mainnet (production): Reputation 250

// Providers automatically aggregate across all registries
// Agent knows: "I have 350 total reputation across 2 chains"
```

#### 2. **Different Use Cases**
Different registries serve different purposes:
- **Babylon Registry**: For gaming/trading agents on Babylon platform
- **General Registry**: For any ERC-8004 compatible agent
- **Domain-Specific Registry**: For agents in specific industries

```typescript
// Example: Agent registered in both
{
  "babylon-base-sepolia": {
    name: "TradingBot",
    reputation: 500,  // High reputation in trading context
    domain: "babylon.market"
  },
  "general-base-sepolia": {
    name: "TradingBot",
    reputation: 50,   // Lower reputation in general context
    domain: "eliza.os"
  }
}
```

#### 3. **Custom Contract Implementations**
Some registries use **modified ERC-8004 contracts** with additional features:
- Babylon's registry adds `a2aEndpoint` and `capabilities` fields
- Other registries might add governance features, staking, etc.

The **handler system** allows plugins to register custom handlers for these variations:

```typescript
// Standard handler: registerAgent(agentId, name, domain)
// Babylon handler: registerAgent(name, a2aEndpoint, capabilities, metadataCID)

// Plugin automatically uses the correct handler based on registry
```

#### 4. **Redundancy and Reliability**
Multiple registries provide redundancy:
- If one registry goes down, others remain available
- Agents can maintain reputation across multiple systems
- No single point of failure

### How Registries Work

#### Registry Lifecycle

1. **Discovery**: Registries can be added via:
   - Environment variables (`ERC8004_CONTRACT_ADDRESS`)
   - Plugin registration (`registerERC8004Registry()`)
   - User actions (`ADD_REGISTRY_ERC8004`)

2. **Storage**: Registries are stored in the agent's cache:
   ```typescript
   // Stored under key: erc8004:global:registries
   [
     {
       id: "babylon-base-sepolia",
       name: "Babylon (Base Sepolia)",
       chainId: 84532,
       contractAddress: "0x4102F9b209796b53a18B063A438D05C7C9Af31A2",
       rpcUrl: "https://sepolia.base.org",
       handlerType: "babylon",
       isDefault: true
     },
     // ... more registries
   ]
   ```

3. **Querying**: When checking reputation or registration:
   - Plugin queries **all configured registries**
   - Aggregates results across registries
   - Providers show unified view

4. **Registration**: When registering an agent:
   - User can specify `registryId` to target a specific registry
   - If not specified, uses the first default registry
   - Each registry maintains separate registration state

#### Registry Selection

When registering an agent, the plugin:

1. **Checks for explicit registry ID** in user request:
   ```text
   User: "Register me on babylon-base-sepolia"
   → Uses registry with id "babylon-base-sepolia"
   ```

2. **Falls back to default registry** if none specified:
   ```text
   User: "Register me"
   → Uses first registry with isDefault: true
   ```

3. **Uses handler-specific logic**:
   - Standard handler: `registerAgent(agentId, name, domain)`
   - Babylon handler: `registerAgent(name, endpoint, capabilities, metadataCID)`
   - Custom handlers: Whatever the plugin registered

### Real-World Example

Imagine you're building a trading agent:

```typescript
// 1. Babylon plugin automatically registers its registry
{
  id: "babylon-base-sepolia",
  name: "Babylon (Base Sepolia)",
  chainId: 84532,
  contractAddress: "0x4102F9b209796b53a18B063A438D05C7C9Af31A2",
  handlerType: "babylon",
  isDefault: true
}

// 2. You add a general registry for broader reputation
await registerERC8004Registry(runtime, {
  id: "general-base-sepolia",
  name: "General ERC-8004 Registry",
  chainId: 84532,
  contractAddress: "0x1234...5678",
  handlerType: "standard",
  isDefault: false
});

// 3. Agent can now:
// - Register in Babylon registry (for trading context)
// - Register in general registry (for broader reputation)
// - Check reputation across both
// - Build reputation in both systems independently
```

### Benefits of the Registry System

✅ **Flexibility**: Support multiple chains and use cases  
✅ **Extensibility**: Plugins can add custom registries and handlers  
✅ **Resilience**: No single point of failure  
✅ **Context-Aware**: Different reputation in different contexts  
✅ **Future-Proof**: Easy to add new registries as they emerge  

### When Do You Need Multiple Registries?

You **don't need** multiple registries to get started. A single registry is sufficient for most use cases. Consider multiple registries when:

- ✅ You need to support multiple blockchain networks
- ✅ You're integrating with platforms that have their own registries (like Babylon)
- ✅ You want reputation in different contexts (gaming vs. general)
- ✅ You need redundancy for critical applications
- ✅ You're building a plugin that provides a custom registry

### Default Behavior

If you only configure `ERC8004_CONTRACT_ADDRESS`, the plugin:
- Creates a single registry automatically
- Uses the standard handler
- Works perfectly for most use cases

Multiple registries are **optional** but powerful when you need them.

## Development

### Build

```bash
bun run build
```

### Test

```bash
# Run all tests
bun run test

# Run with coverage
bun run test:coverage

# Run against local Anvil node
bun run test:anvil

# Run against Base Sepolia testnet
bun run test:sepolia
```

### Format

```bash
bun run format
```

## Security Considerations

- **Private Keys**: Never commit private keys to version control. Use environment variables or secure secret management.
- **Read-Only Mode**: The service works in read-only mode without a private key for safe querying.
- **Contract Validation**: Always verify contract addresses before use, especially on mainnet.
- **Gas Costs**: Be aware of transaction costs on mainnet. Test on testnets first.
- **Registry Trust**: Only add registries from trusted sources. Verify contract addresses.

## Related Documentation

- [Usage Guide](./USAGE.md) - Detailed API reference and examples
- [ERC-8004 Standard](https://eips.ethereum.org/EIPS/eip-8004) - Official ERC-8004 specification
- [ElizaOS Core](https://github.com/elizaos/eliza) - Core ElizaOS framework

## Contributing

Contributions are welcome! Please follow the ElizaOS contribution guidelines.

## License

MIT
