# On-Chain Integration Tests

These tests interact with a real blockchain to verify the ERC-8004 plugin functionality.

## Prerequisites

### 1. Install Foundry (for Anvil local testnet)

```bash
curl -L https://foundry.paradigm.xyz | bash
foundryup
```

### 2. Start Anvil Local Testnet

```bash
# Start Anvil on default port 8545
anvil --port 8545
```

Anvil will provide 10 test accounts with 10,000 ETH each. The first account's private key is:
```
0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
```

## Deploy Test Contract

### Option 1: Using an existing ERC-8004 contract

If you have the amongus-8004 project:

```bash
cd /path/to/amongus-8004
forge create --rpc-url http://localhost:8545 \
  --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 \
  src/ERC8004Registry.sol:ERC8004Registry
```

### Option 2: Deploy a mock contract

We've provided a minimal mock contract for testing:

```bash
cd packages/plugin-8004
bun run deploy:test
```

This will deploy a test contract and save the address.

## Configure Environment

Set the contract address (from deployment output):

```bash
export ERC8004_CONTRACT_ADDRESS=0x5FbDB2315678afecb367f032d93F642f64180aa3
export ERC8004_RPC_URL=http://localhost:8545
export ERC8004_PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
```

Or create a `.env.test` file:

```env
ERC8004_CONTRACT_ADDRESS=0x5FbDB2315678afecb367f032d93F642f64180aa3
ERC8004_RPC_URL=http://localhost:8545
ERC8004_PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
```

## Run Tests

```bash
# Run all on-chain tests
bun test

# Run with verbose output
bun test --reporter=verbose

# Run specific test
bun test service.test.ts -t "should register"

# Watch mode
bun test --watch
```

## Test Structure

The tests are organized into the following sections:

1. **Service Initialization** - Verifies blockchain connection and service setup
2. **Address Validation** - Tests Ethereum address validation
3. **Reputation Formatting** - Tests score formatting
4. **Agent Registration** - Tests on-chain agent registration
5. **Agent Update** - Tests updating agent information
6. **Agent Endorsement** - Tests endorsing agents and reputation changes
7. **Agent Reporting** - Tests reporting malicious agents
8. **Agent Deactivation** - Tests deactivating agents
9. **Cache Functionality** - Verifies caching works correctly
10. **Error Handling** - Tests error scenarios
11. **Read-Only Mode** - Tests read-only functionality

## Test Flow

Each test run will:
1. Generate a unique test agent ID
2. Register the agent on-chain
3. Perform various operations (update, endorse, report)
4. Verify on-chain state changes
5. Test deactivation
6. Clean up

## Troubleshooting

### "Failed to connect to network"

**Solution**: Make sure Anvil is running:
```bash
anvil --port 8545
```

### "Contract address not set"

**Solution**: Deploy a contract and set the environment variable:
```bash
export ERC8004_CONTRACT_ADDRESS=0x...
```

### "Transaction reverted"

**Possible causes**:
- Contract doesn't match expected ABI
- Agent already registered
- Insufficient gas
- Wrong network

Check Anvil logs for detailed error messages.

### "Test timeout"

**Solution**: Increase timeout or check if:
- Anvil is responding
- Network is not congested
- Contract is properly deployed

## Testing on Public Testnets

You can also run these tests on public testnets:

### Base Sepolia

```bash
export ERC8004_CONTRACT_ADDRESS=0x... # Your deployed contract
export ERC8004_RPC_URL=https://sepolia.base.org
export ERC8004_PRIVATE_KEY=0x... # Your test wallet private key
export ERC8004_CHAIN_ID=84532

bun test
```

### Ethereum Sepolia

```bash
export ERC8004_CONTRACT_ADDRESS=0x...
export ERC8004_RPC_URL=https://rpc.sepolia.org
export ERC8004_PRIVATE_KEY=0x...
export ERC8004_CHAIN_ID=11155111

bun test
```

**Note**: Public testnet tests will be slower and require testnet ETH. Get free testnet ETH from:
- Base Sepolia: https://www.coinbase.com/faucets/base-ethereum-sepolia-faucet
- Ethereum Sepolia: https://sepoliafaucet.com/

## CI/CD Integration

For CI/CD pipelines, you can:

1. Run Anvil in the background
2. Deploy the contract automatically
3. Run tests
4. Clean up

Example GitHub Actions:

```yaml
- name: Install Foundry
  uses: foundry-rs/foundry-toolchain@v1

- name: Start Anvil
  run: anvil --port 8545 &
  
- name: Deploy Test Contract
  run: bun run deploy:test
  
- name: Run Tests
  run: bun test
```

## Performance Benchmarks

Expected test execution times on Anvil:

- Service initialization: < 1s
- Agent registration: 1-3s
- Agent queries: < 500ms (first call), < 50ms (cached)
- Agent update: 1-3s
- Endorsement: 1-3s
- Full test suite: 30-60s

## Clean Up

After testing, you can:

1. Stop Anvil: `Ctrl+C` in the Anvil terminal
2. Clear environment variables:
   ```bash
   unset ERC8004_CONTRACT_ADDRESS
   unset ERC8004_PRIVATE_KEY
   ```

## Additional Resources

- [Foundry Book](https://book.getfoundry.sh/)
- [Anvil Documentation](https://book.getfoundry.sh/anvil/)
- [ERC-8004 Specification](https://github.com/lalalune/amongus-8004)
- [Ethers.js Documentation](https://docs.ethers.org/)

