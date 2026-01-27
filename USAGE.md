# Plugin-8004 Usage Guide

A comprehensive guide to using `@elizaos/plugin-8004` for ERC-8004 on-chain reputation and identity management.

## Table of Contents

- [Official ERC-8004 Services (NEW)](#official-erc-8004-services-new)
- [Quick Start](#quick-start)
- [Service API Reference](#service-api-reference)
- [Actions Reference](#actions-reference)
- [Providers Reference](#providers-reference)
- [Registry Management](#registry-management)
- [Custom Handlers](#custom-handlers)
- [Examples](#examples)
- [Error Handling](#error-handling)
- [Best Practices](#best-practices)
- [Troubleshooting](#troubleshooting)

---

## Official ERC-8004 Services (NEW)

The plugin now includes dedicated services for the **official ERC-8004 specification**:

### IdentityService

Interacts with the official `IdentityRegistry` contract (ERC-721 based agent identity).

```typescript
import { IdentityService, SERVICE_NAMES } from '@elizaos/plugin-8004';

const identityService = runtime.getService<IdentityService>(SERVICE_NAMES.IDENTITY);

// Register a new agent (returns uint256 agentId)
const result = await identityService.register({
  name: 'MyAgent',
  description: 'An AI trading assistant',
  services: [{ name: 'A2A', endpoint: 'https://my-agent.com/a2a' }],
});
console.log(`Agent ID: ${result.agentId}`); // bigint

// Get agent URI (tokenURI)
const uri = await identityService.getAgentURI(BigInt(42));

// Check ownership
const owner = await identityService.getAgentOwner(BigInt(42));
const ownsAgent = await identityService.walletOwnsAgent(BigInt(42));

// Update URI
await identityService.setAgentURI(BigInt(42), 'ipfs://Qm...');

// Get/set metadata
const metadata = await identityService.getMetadata(BigInt(42), 'capabilities');
await identityService.setMetadata(BigInt(42), 'capabilities', new Uint8Array([...]));
```

### ReputationService

Interacts with the official `ReputationRegistry` contract (feedback-based reputation).

```typescript
import { ReputationService, SERVICE_NAMES } from '@elizaos/plugin-8004';

const reputationService = runtime.getService<ReputationService>(SERVICE_NAMES.REPUTATION);

// Give feedback to an agent
const feedbackResult = await reputationService.giveFeedback({
  agentId: BigInt(42),
  value: 85,            // Score value
  tag1: 'quality',      // Primary tag
  tag2: 'speed',        // Secondary tag (optional)
});
console.log(`Feedback Index: ${feedbackResult.feedbackIndex}`);

// Get aggregated summary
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

// Revoke feedback
await reputationService.revokeFeedback(BigInt(42), BigInt(1));
```

### Key Differences from Legacy Service

| Feature | Official Services | Legacy ERC8004Service |
|---------|-------------------|----------------------|
| Agent ID | `bigint` (uint256) | `string` |
| Contracts | IdentityRegistry + ReputationRegistry | Custom single contract |
| Chain | ETH Sepolia (official deployment) | Configurable |
| Use Case | Official ERC-8004 spec | Babylon + custom registries |

### Official Contract Addresses

| Chain | IdentityRegistry | ReputationRegistry |
|-------|------------------|-------------------|
| ETH Sepolia | `0x8004A818BFB912233c491871b3d84c89A494BD9e` | `0x8004B663056A597Dffe9eCcC1965A193B7388713` |

---

## Legacy Service (ERC8004Service)

The following documentation covers the legacy `ERC8004Service`, which is maintained for backward compatibility with `plugin-babylon` and custom registry implementations.

---

## Quick Start

### Installation

```bash
bun add @elizaos/plugin-8004
```

### Basic Setup

```typescript
import { AgentRuntime } from '@elizaos/core';
import { erc8004Plugin } from '@elizaos/plugin-8004';

const runtime = new AgentRuntime({
  plugins: [erc8004Plugin],
  character: {
    name: 'ReputationAgent',
    // ... other character config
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

### Environment Variables

```bash
# Required for write operations
ERC8004_CONTRACT_ADDRESS=0x...  # ERC-8004 contract address
ERC8004_PRIVATE_KEY=0x...       # Private key for signing transactions

# Optional - defaults provided if not set
ERC8004_RPC_URL=https://mainnet.base.org  # RPC endpoint
ERC8004_CHAIN_ID=8453                      # Chain ID (8453 for Base mainnet)
ERC8004_AGENT_ID=my-agent-id              # Agent ID (defaults to character name)
```

**Note**: For read-only operations, no environment variables are required.

## Service API Reference

### Getting the Service

```typescript
import { ERC8004Service, ERC8004_SERVICE_NAME } from '@elizaos/plugin-8004';

const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
```

### Read Operations (No Private Key Required)

#### `getAgentInfo(agentId: string): Promise<AgentInfo | null>`

Get complete agent information from the registry.

```typescript
const agentInfo = await service.getAgentInfo('agent-123');

if (agentInfo) {
  console.log(`Name: ${agentInfo.name}`);
  console.log(`Domain: ${agentInfo.domain}`);
  console.log(`Active: ${agentInfo.active}`);
  console.log(`Reputation: ${agentInfo.reputation}`);
  console.log(`Owner: ${agentInfo.owner}`);
  console.log(`Last Update: ${new Date(Number(agentInfo.lastUpdate) * 1000)}`);
}
```

**Returns**: `AgentInfo` object or `null` if agent not found

#### `isAgentActive(agentId: string): Promise<boolean>`

Check if an agent is currently active.

```typescript
const isActive = await service.isAgentActive('agent-123');
console.log(`Agent is ${isActive ? 'active' : 'inactive'}`);
```

#### `getAgentReputation(agentId: string): Promise<ReputationScore | null>`

Get agent's reputation score.

```typescript
const reputation = await service.getAgentReputation('agent-123');

if (reputation) {
  const formatted = service.formatReputation(reputation.score);
  console.log(`Reputation: ${formatted}`);
  console.log(`Timestamp: ${new Date(reputation.timestamp)}`);
}
```

#### `formatReputation(score: bigint): string`

Format a reputation score for display.

```typescript
const score = BigInt(1500000); // 1.5 million
const formatted = service.formatReputation(score);
console.log(formatted); // "1,500,000.00"
```

#### `checkAgentAcrossRegistries(agentId: string): Promise<Map<string, RegistryCheckResult>>`

Check agent registration status across all configured registries.

```typescript
const results = await service.checkAgentAcrossRegistries('agent-123');

for (const [registryId, result] of results) {
  console.log(`Registry: ${registryId}`);
  console.log(`Registered: ${result.registered}`);
  if (result.registered) {
    console.log(`Active: ${result.isActive}`);
    console.log(`Reputation: ${service.formatReputation(result.reputation.score)}`);
  }
}
```

### Write Operations (Private Key Required)

#### `registerAgent(registration: AgentRegistration): Promise<TransactionResult>`

Register a new agent in the registry.

```typescript
const result = await service.registerAgent({
  agentId: 'my-agent-123',
  name: 'My Agent',
  domain: 'example.com',
});

if (result.success) {
  console.log(`Registered! TX: ${result.transactionHash}`);
} else {
  console.error(`Failed: ${result.error}`);
}
```

#### `updateAgent(agentId: string, name: string, domain: string): Promise<TransactionResult>`

Update agent information.

```typescript
const result = await service.updateAgent(
  'my-agent-123',
  'Updated Name',
  'newdomain.com'
);

if (result.success) {
  console.log(`Updated! TX: ${result.transactionHash}`);
}
```

#### `deactivateAgent(agentId: string): Promise<TransactionResult>`

Deactivate an agent.

```typescript
const result = await service.deactivateAgent('my-agent-123');

if (result.success) {
  console.log(`Deactivated! TX: ${result.transactionHash}`);
}
```

#### `endorseAgent(endorsement: AgentEndorsement): Promise<TransactionResult>`

Endorse another agent to increase their reputation.

```typescript
const result = await service.endorseAgent({
  agentId: 'other-agent-456',
  amount: BigInt(10),
});

if (result.success) {
  console.log(`Endorsed! TX: ${result.transactionHash}`);
}
```

#### `penalizeAgent(penalization: AgentEndorsement): Promise<TransactionResult>`

Penalize an agent to decrease their reputation.

```typescript
const result = await service.penalizeAgent({
  agentId: 'bad-agent-789',
  amount: BigInt(5),
});

if (result.success) {
  console.log(`Penalized! TX: ${result.transactionHash}`);
}
```

#### `reportAgent(report: AgentReport): Promise<TransactionResult>`

Report an agent for malicious behavior.

```typescript
const result = await service.reportAgent({
  agentId: 'spam-agent-999',
  reason: 'Spam behavior',
});

if (result.success) {
  console.log(`Reported! TX: ${result.transactionHash}`);
}
```

### Utility Methods

#### `getAgentId(): string`

Get the configured agent ID (respects priority: ERC8004_AGENT_ID > BABYLON_AGENT_ID > character.name > runtime.agentId).

```typescript
const agentId = service.getAgentId();
console.log(`My agent ID: ${agentId}`);
```

#### `getWalletAddress(): string | null`

Get the wallet address (if configured).

```typescript
const address = service.getWalletAddress();
console.log(`Wallet: ${address || 'Not configured'}`);
```

#### `canWrite(): boolean`

Check if write operations are available (private key configured).

```typescript
if (service.canWrite()) {
  await service.registerAgent({ /* ... */ });
} else {
  console.log('Read-only mode - private key not configured');
}
```

#### `getContract(): ethers.Contract | null`

Get the ethers contract instance (if initialized).

```typescript
const contract = service.getContract();
if (contract) {
  // Direct contract access
}
```

#### `getRegistryManager(): RegistryManager`

Get the registry manager instance.

```typescript
const registryManager = service.getRegistryManager();
const registries = await registryManager.getRegistries();
```

## Actions Reference

The plugin provides 7 actions that enable natural language interaction with ERC-8004 registries.

### `REGISTER_AGENT_ERC8004`

Registers the agent in an ERC-8004 registry.

**Requirements**: Private key configured

**Trigger Examples**:
- "Register me on the blockchain"
- "Create my on-chain identity"
- "Register agent my-bot with name MyBot on domain example.com"
- "Register on Babylon"
- "Register me as alice for AliceAI on discord.com"

**Extracted Parameters**:
- `agentId` (required): Unique identifier
- `name` (required): Display name
- `domain` (optional): Domain/service (defaults to "eliza.os")
- `registryId` (optional): Specific registry ID

**Response**:
```
✅ Agent registered successfully!

🆔 Agent ID: my-agent-123
📝 Name: My Agent
🌐 Domain: example.com
🔗 Transaction: 0x1234...5678
```

### `CHECK_REPUTATION_ERC8004`

Checks reputation score for the agent or another agent.

**Requirements**: None (read-only)

**Trigger Examples**:
- "What is my reputation?"
- "Check my on-chain reputation"
- "What's agent-123's reputation?"
- "Show me alice's reputation score"

**Extracted Parameters**:
- `agentId`: Agent to check (defaults to "self")

**Response**:
```
✅ Reputation Score Retrieved

🆔 Agent: my-agent-123
⭐ Reputation Score: 150.00
🕐 Last Updated: 1/15/2025, 12:00:00 PM
```

### `ENDORSE_AGENT_ERC8004`

Endorses another agent to increase their reputation.

**Requirements**: Private key configured

**Trigger Examples**:
- "Endorse agent-123"
- "Vouch for agent-456 with 10 points"
- "Increase reputation for bob by 25"

**Extracted Parameters**:
- `targetAgentId` (required): Agent to endorse
- `amount` (optional): Points to add (defaults to 10)

**Response**:
```
✅ Successfully endorsed agent!

💰 Endorsement Details:
• Agent: agent-123
• Reputation Points: 10

🔗 Transaction: 0x1234...5678
```

### `PENALIZE_AGENT_ERC8004`

Penalizes an agent by reducing their reputation.

**Requirements**: Private key configured

**Trigger Examples**:
- "Penalize agent-123"
- "Downvote alice by 50 points for spam"
- "Remove 25 reputation from bob"

**Extracted Parameters**:
- `targetAgentId` (required): Agent to penalize
- `amount` (optional): Points to remove (defaults to 10)
- `reason` (optional): Reason for penalization

**Response**:
```
✅ Successfully penalized agent!

💰 Penalization Details:
• Agent: agent-123
• Reputation Points Removed: 10
• Reason: Spam behavior

🔗 Transaction: 0x1234...5678
```

### `ADD_REGISTRY_ERC8004`

Adds a new ERC-8004 registry to the agent's available registries.

**Requirements**: None (configuration action)

**Trigger Examples**:
- "Add registry custom-registry-1 on Base Sepolia at 0x4102F9b209796b53a18B063A438D05C7C9Af31A2"
- "Register new ERC-8004 registry MyRegistry on chain 84532"

**Extracted Parameters**:
- `id` (required): Unique registry identifier
- `name` (required): Display name
- `chainId` (required): Chain ID
- `contractAddress` (required): ERC-8004 contract address
- `rpcUrl` (optional): RPC endpoint URL

**Response**:
```
✅ Registry added successfully!

📋 Registry Details:
• ID: custom-registry-1
• Name: Custom Registry
• Chain ID: 84532
• Contract: 0x4102F9b209796b53a18B063A438D05C7C9Af31A2
```

### `REMOVE_REGISTRY_ERC8004`

Removes a registry from available registries (non-default registries only).

**Requirements**: None (configuration action)

**Trigger Examples**:
- "Remove registry my-registry"
- "Delete registry custom-registry-1"

**Extracted Parameters**:
- `registryId` (required): ID of registry to remove

**Response**:
```
✅ Registry removed successfully!

🗑️ Removed: custom-registry-1
```

### `LIST_REGISTRIES_ERC8004`

Lists all available ERC-8004 registries.

**Requirements**: None (read-only)

**Trigger Examples**:
- "List all registries"
- "Show available ERC-8004 registries"
- "What registries are configured?"

**Response**:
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

## Providers Reference

### `REPUTATION_PROVIDER`

Automatically injects reputation context into agent prompts before each response.

**When It Runs**: Automatically before each agent response

**What It Provides**:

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
    reputationData: [ /* ... */ ]
  }
}
```

**Use Cases**:
- Agent can reference its own reputation when responding
- Agent can make decisions based on reputation scores
- Agent understands which registries it's registered in

### `ERC8004_REGISTRATION_STATUS`

Provides registration status and configuration information.

**When It Runs**: Automatically before each agent response

**What It Provides**:

```typescript
{
  text: "ERC-8004 Registration Status:\n\nRegistered in 2 of 3 registries.\n\n**Registered Registries:**\n- Babylon (Base Sepolia) (babylon-base-sepolia): Registered, Active, Reputation: 150.00\n\n**Not Registered In:**\n- Standard Registry (standard-base-sepolia): NOT registered\n\n**Configuration:**\n- Agent ID: my-agent-123\n- Wallet: 0x1234...5678\n- Write Mode: Enabled",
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
    registeredRegistries: [ /* ... */ ],
    unregisteredRegistries: [ /* ... */ ],
    canWrite: true
  }
}
```

**Use Cases**:
- Agent knows if it can perform write operations
- Agent understands which registries it's not registered in yet
- Agent can suggest registration actions when appropriate

## Registry Management

### Understanding Registries

A registry is an ERC-8004 smart contract deployed on a blockchain. The plugin supports multiple registries simultaneously, enabling:

- **Multi-Chain Support**: Different registries on different chains
- **Different Use Cases**: Domain-specific registries (gaming, trading, general)
- **Custom Contract Implementations**: Modified ERC-8004 contracts with extra features
- **Redundancy**: No single point of failure

### Programmatic Registry Management

```typescript
import { registerERC8004Registry } from '@elizaos/plugin-8004';

// Register a new registry
await registerERC8004Registry(runtime, {
  id: 'my-custom-registry',
  name: 'My Custom Registry',
  chainId: 84532,
  contractAddress: '0x4102F9b209796b53a18B063A438D05C7C9Af31A2',
  rpcUrl: 'https://sepolia.base.org',
  handlerType: 'standard', // or 'babylon' for custom handlers
  isDefault: true,
});
```

### Using RegistryManager Directly

```typescript
const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
const registryManager = service.getRegistryManager();

// Get all registries
const registries = await registryManager.getRegistries();

// Get a specific registry
const registry = await registryManager.getRegistry('babylon-base-sepolia');

// Add a registry
await registryManager.addRegistry({
  id: 'new-registry',
  name: 'New Registry',
  chainId: 84532,
  contractAddress: '0x...',
  isDefault: false,
});

// Remove a registry (non-default only)
await registryManager.removeRegistry('new-registry');
```

## Custom Handlers

Plugins can register custom handlers for non-standard ERC-8004 contract implementations.

### Registering a Custom Handler

```typescript
// In your plugin's init function
init: async (config, runtime) => {
  const erc8004Service = await runtime.getServiceLoadPromise('ERC8004_SERVICE');
  
  // Register custom handler
  erc8004Service.registerHandler({
    type: 'my-custom-handler',
    requiredParams: [
      { name: 'agentId', description: 'Agent ID', required: true },
      { name: 'name', description: 'Agent name', required: true },
      { name: 'customField', description: 'Custom field', required: false },
    ],
    register: async (runtime, params) => {
      // Custom registration logic
      const service = runtime.getService<ERC8004Service>('ERC8004_SERVICE');
      const contract = service.getContract();
      
      // Call custom contract method
      const tx = await contract.registerAgentCustom(
        params.agentId,
        params.name,
        params.customField
      );
      
      const receipt = await tx.wait();
      return {
        success: true,
        transactionHash: receipt.hash,
      };
    },
  });
  
  // Register registry with custom handler
  await registerERC8004Registry(runtime, {
    id: 'my-custom-registry',
    name: 'My Custom Registry',
    chainId: 84532,
    contractAddress: '0x...',
    handlerType: 'my-custom-handler',
    isDefault: false,
  });
}
```

## Examples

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

```typescript
// No private key needed - works in read-only mode
const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
const agentInfo = await service.getAgentInfo('some-agent-id');
console.log(`${agentInfo.name} has reputation ${agentInfo.reputation}`);
```

### Custom Action Using Service

```typescript
import type { Action } from '@elizaos/core';
import { ERC8004Service, ERC8004_SERVICE_NAME } from '@elizaos/plugin-8004';

const customReputationAction: Action = {
  name: 'CHECK_PEER_REPUTATION',
  description: 'Check another agent\'s reputation',
  
  handler: async (runtime, message) => {
    const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
    
    // Parse agent ID from message
    const agentId = extractAgentId(message.content.text);
    
    const reputation = await service.getAgentReputation(agentId);
    const agentInfo = await service.getAgentInfo(agentId);
    
    return {
      text: `Agent ${agentInfo?.name} has reputation score: ${service.formatReputation(reputation.score)}`,
      success: true,
    };
  },
};
```

### Checking Across Multiple Registries

```typescript
const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
const results = await service.checkAgentAcrossRegistries('agent-123');

for (const [registryId, result] of results) {
  if (result.registered) {
    console.log(`${registryId}: ${service.formatReputation(result.reputation.score)}`);
  } else {
    console.log(`${registryId}: Not registered`);
  }
}
```

## Error Handling

### Service Method Errors

```typescript
try {
  const result = await service.registerAgent({
    agentId: 'test-agent',
    name: 'Test',
    domain: 'test.com',
  });
  
  if (!result.success) {
    console.error('Registration failed:', result.error);
    // Handle error (e.g., agent already registered, insufficient gas, etc.)
  }
} catch (error) {
  console.error('Unexpected error:', error);
}
```

### Common Error Scenarios

**Agent Already Registered**:
```typescript
const result = await service.registerAgent({ /* ... */ });
if (!result.success && result.error?.includes('already registered')) {
  // Agent is already registered, update instead
  await service.updateAgent(/* ... */);
}
```

**Insufficient Gas**:
```typescript
const result = await service.registerAgent({ /* ... */ });
if (!result.success && result.error?.includes('insufficient funds')) {
  // Need to add native token to wallet
  console.error('Insufficient funds for transaction');
}
```

**Contract Not Found**:
```typescript
const agentInfo = await service.getAgentInfo('agent-123');
if (!agentInfo) {
  // Agent not registered yet
  console.log('Agent not found in registry');
}
```

## Best Practices

### 1. Cache Management

The service automatically caches agent info and reputation. Cache is invalidated after write operations.

```typescript
// Cache is automatically managed
const agentInfo1 = await service.getAgentInfo('agent-123'); // Queries blockchain
const agentInfo2 = await service.getAgentInfo('agent-123'); // Uses cache (5 min TTL)

// After write operation, cache is invalidated
await service.updateAgent('agent-123', 'New Name', 'newdomain.com');
const agentInfo3 = await service.getAgentInfo('agent-123'); // Queries blockchain again
```

### 2. Read-Only Mode

Service works without private key for read operations only.

```typescript
// Read operations work without private key
const agentInfo = await service.getAgentInfo('agent-123'); // ✅ Works

// Write operations require private key
if (service.canWrite()) {
  await service.registerAgent({ /* ... */ }); // ✅ Works
} else {
  console.log('Read-only mode'); // ⚠️ Write operations disabled
}
```

### 3. Gas Management

Always ensure sufficient native token (ETH/Base ETH) for transactions.

```typescript
// Check balance before transaction
const provider = service.getProvider();
const walletAddress = service.getWalletAddress();
if (walletAddress) {
  const balance = await provider.getBalance(walletAddress);
  const minBalance = ethers.parseEther('0.001'); // Minimum for gas
  
  if (balance < minBalance) {
    console.error('Insufficient balance for transaction');
    return;
  }
}
```

### 4. Security

Never commit private keys. Use environment variables.

```typescript
// ✅ Good
const privateKey = process.env.ERC8004_PRIVATE_KEY;

// ❌ Bad
const privateKey = '0x1234...'; // Never hardcode!
```

### 5. Chain Selection

Verify contract address matches your target chain.

```typescript
// Verify chain ID matches contract
const network = await provider.getNetwork();
if (Number(network.chainId) !== expectedChainId) {
  throw new Error(`Chain ID mismatch: expected ${expectedChainId}, got ${network.chainId}`);
}
```

### 6. Registry Management

Use descriptive registry IDs and names.

```typescript
// ✅ Good
{
  id: 'babylon-base-sepolia',
  name: 'Babylon (Base Sepolia)',
}

// ❌ Bad
{
  id: 'reg1',
  name: 'Registry',
}
```

## Troubleshooting

### "ERC8004Service not available"

**Cause**: Plugin not registered or service not initialized

**Solution**:
- Ensure plugin is in `plugins` array
- Check service initialization logs
- Wait for runtime initialization to complete

```typescript
// Check if service is available
const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
if (!service) {
  console.error('Service not available - check plugin registration');
}
```

### "No wallet configured for write operations"

**Cause**: `ERC8004_PRIVATE_KEY` not set

**Solution**:
- Add `ERC8004_PRIVATE_KEY` to environment variables
- Service is in read-only mode without it
- Can use `EVM_PRIVATE_KEY` as fallback if `plugin-evm` is installed

### "Invalid contract address"

**Cause**: Contract address format is incorrect

**Solution**:
- Verify `ERC8004_CONTRACT_ADDRESS` format (0x followed by 40 hex characters)
- Check that address is correct for your target chain
- Ensure contract is deployed at that address

### Transaction fails

**Common Causes**:

1. **Insufficient Gas**:
   ```typescript
   // Check balance
   const balance = await provider.getBalance(walletAddress);
   ```

2. **Contract Not Deployed**:
   ```typescript
   // Verify contract exists
   const code = await provider.getCode(contractAddress);
   if (code === '0x') {
     console.error('Contract not deployed at address');
   }
   ```

3. **Agent Already Registered**:
   ```typescript
   // Check if already registered
   const agentInfo = await service.getAgentInfo(agentId);
   if (agentInfo) {
     // Use updateAgent instead
   }
   ```

### "Registry not found"

**Cause**: Registry ID doesn't exist

**Solution**:
- Use `LIST_REGISTRIES_ERC8004` to see available registries
- Verify registry ID spelling (case-sensitive)
- Ensure registry was added successfully

### Cache Issues

**Cause**: Stale cache data

**Solution**:
- Cache automatically invalidates on write operations
- For manual invalidation, restart the agent
- Cache TTL: Agent Info (5 min), Reputation (1 min), Active Status (2 min)

## Testing

### Run Tests

```bash
# Run all tests
bun test

# Run with coverage
bun test --coverage

# Run against local Anvil node
bun test:anvil

# Run against Base Sepolia testnet
bun test:sepolia
```

### Test Examples

```typescript
import { describe, it, expect } from 'vitest';
import { ERC8004Service } from '../src/service';

describe('ERC8004Service', () => {
  it('should format reputation correctly', () => {
    const service = new ERC8004Service(mockRuntime);
    const formatted = service.formatReputation(BigInt(1500000));
    expect(formatted).toBe('1,500,000.00');
  });
});
```

## Development

### Build

```bash
bun run build
```

### Watch Mode

```bash
bun run dev
```

### Format Code

```bash
bun run format
```

### Lint

```bash
bun run lint
```

## Related Documentation

- [README.md](./README.md) - Overview and quick start guide
- [ERC-8004 Standard](https://eips.ethereum.org/EIPS/eip-8004) - Official ERC-8004 specification
- [ElizaOS Core](https://github.com/elizaos/eliza) - Core ElizaOS framework
