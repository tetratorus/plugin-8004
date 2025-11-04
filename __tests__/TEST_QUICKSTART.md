# On-Chain Testing Quick Start

This guide will get you running real on-chain integration tests in under 5 minutes.

## 🚀 Quick Start (One Command)

```bash
# Terminal 1: Start Anvil
bun run anvil
```

```bash
# Terminal 2: Deploy contract and run tests
bun run setup:test
```

That's it! The tests will deploy a mock ERC-8004 contract to your local Anvil instance and run the full integration test suite.

## 📋 Step-by-Step

### 1. Install Foundry (if not already installed)

```bash
curl -L https://foundry.paradigm.xyz | bash
foundryup
```

### 2. Start Local Blockchain

Open a terminal and start Anvil:

```bash
cd packages/plugin-8004
bun run anvil
```

You should see:
```
Starting Anvil...
Listening on 0.0.0.0:8545
```

Anvil provides 10 test accounts with 10,000 ETH each.

### 3. Deploy Test Contract

In a new terminal:

```bash
cd packages/plugin-8004
bun run deploy:test
```

This will:
- Compile the MockERC8004Registry contract
- Deploy it to Anvil
- Save configuration to `__tests__/.env.test`

### 4. Run Tests

```bash
bun test
```

Or with verbose output:

```bash
bun run test:verbose
```

## 🧪 Test Coverage

The integration tests cover:

1. **Service Initialization** ✅
   - Blockchain connection
   - Wallet setup
   - Contract interaction

2. **Agent Registration** ✅
   - On-chain registration
   - Transaction verification
   - Event emission

3. **Agent Queries** ✅
   - Get agent info
   - Check active status
   - Get reputation score

4. **Agent Updates** ✅
   - Update name and domain
   - Verify changes on-chain

5. **Agent Endorsement** ✅
   - Endorse agents
   - Reputation increases
   - Event tracking

6. **Agent Reporting** ✅
   - Report malicious behavior
   - Transaction success

7. **Agent Deactivation** ✅
   - Deactivate agent
   - Verify inactive status

8. **Caching** ✅
   - Cache hit/miss
   - Performance verification

9. **Error Handling** ✅
   - Non-existent agents
   - Duplicate registration
   - Permission checks

10. **Read-Only Mode** ✅
    - Works without private key
    - Read operations succeed
    - Write operations fail gracefully

## 📊 Expected Output

```
✓ __tests__/service.test.ts (26)
  ✓ ERC8004Service - On-Chain Integration Tests (26)
    ✓ Service Initialization (3)
      ✓ should create and initialize service with real blockchain connection
      ✓ should connect to the correct network
      ✓ should have sufficient balance for transactions
    ✓ Address Validation (2)
      ✓ should validate correct Ethereum addresses
      ✓ should reject invalid addresses
    ✓ Reputation Formatting (1)
      ✓ should format reputation scores correctly
    ✓ Agent Registration (On-Chain) (4)
      ✓ should register a new agent on-chain
      ✓ should retrieve registered agent info from chain
      ✓ should check if agent is active on-chain
      ✓ should get agent reputation from chain
    ... and more

Test Files  1 passed (1)
     Tests  26 passed (26)
  Start at  10:30:42
  Duration  45.2s
```

## 🎯 Individual Test Commands

```bash
# Run all tests
bun test

# Watch mode (re-run on file changes)
bun run test:watch

# Verbose output
bun run test:verbose

# Run specific test
bun test -t "should register"

# Coverage report
bun run test:coverage
```

## 🔍 Debugging

### View Anvil Logs

Anvil shows all transactions in real-time:

```
eth_sendRawTransaction
    Transaction: 0x1234...
    Gas used: 123456
    Block Number: 1
    Block Hash: 0xabcd...
```

### Enable Test Debugging

Add `--inspect` to vitest:

```bash
vitest run --inspect
```

### Check Contract State

Use cast (Foundry tool):

```bash
# Check if agent is registered
cast call $ERC8004_CONTRACT_ADDRESS \
  "isAgentActive(string)(bool)" \
  "test-agent-123" \
  --rpc-url http://localhost:8545
```

## 🌐 Testing on Public Testnets

### Base Sepolia Deployment

Testing on Base Sepolia provides a real testnet environment with actual network conditions.

#### Prerequisites

1. Get testnet ETH from faucet: https://www.coinbase.com/faucets/base-ethereum-sepolia-faucet

2. Set your deployer private key:
```bash
export DEPLOYER_PRIVATE_KEY=0x... # Your testnet wallet private key
```

⚠️ **Security Warning**: 
- Never commit private keys to git
- Use a dedicated testnet wallet, not your mainnet wallet
- Store keys in environment variables or secure key management

#### Quick Deploy to Base Sepolia

```bash
cd packages/plugin-8004/__tests__
export DEPLOYER_PRIVATE_KEY=0x... # Your testnet private key
bash deploy-sepolia.sh
```

The script will:
- Verify your wallet balance
- Compile and deploy the MockERC8004Registry contract
- Save configuration to `.env.sepolia`
- Display the deployed contract address

#### Run Tests on Base Sepolia

After deployment, source the environment and run tests:

```bash
# Load Base Sepolia configuration
source __tests__/.env.sepolia

# Set your private key for write operations
export ERC8004_PRIVATE_KEY=$DEPLOYER_PRIVATE_KEY

# Run tests
bun test
```

#### Manual Deployment (Alternative)

If you prefer manual deployment:

```bash
cd packages/plugin-8004/__tests__

# Deploy
forge create \
  --rpc-url https://sepolia.base.org \
  --private-key $DEPLOYER_PRIVATE_KEY \
  MockERC8004.sol:MockERC8004Registry

# Set environment
export ERC8004_CONTRACT_ADDRESS=0x... # from deployment output
export ERC8004_RPC_URL=https://sepolia.base.org
export ERC8004_PRIVATE_KEY=$DEPLOYER_PRIVATE_KEY
export ERC8004_CHAIN_ID=84532

# Run tests
bun test
```

#### View on Block Explorer

Once deployed, you can view your contract on Base Sepolia explorer:
```
https://sepolia.basescan.org/address/$ERC8004_CONTRACT_ADDRESS
```

## 🛠️ Troubleshooting

### "Failed to connect to network"

**Problem**: Anvil not running

**Solution**:
```bash
# Check if Anvil is running
curl http://localhost:8545

# Start Anvil if not running
bun run anvil
```

### "Contract address not set"

**Problem**: Contract not deployed or environment not configured

**Solution**:
```bash
# Deploy and configure automatically
bun run deploy:test

# Or manually set
export ERC8004_CONTRACT_ADDRESS=0x5FbDB2315678afecb367f032d93F642f64180aa3
```

### "Transaction reverted"

**Problem**: Contract call failed

**Solution**:
- Check Anvil logs for error details
- Verify contract ABI matches deployment
- Ensure sufficient gas/balance

### "Test timeout"

**Problem**: Network slow or unresponsive

**Solution**:
- Check Anvil is running and responsive
- Restart Anvil if needed
- Increase test timeout in test file

### "Agent already registered"

**Problem**: Test didn't clean up from previous run

**Solution**:
```bash
# Restart Anvil to reset state
# Ctrl+C in Anvil terminal, then:
bun run anvil

# Redeploy contract
bun run deploy:test

# Run tests
bun test
```

## 📝 Test Development

### Adding New Tests

1. Open `__tests__/service.test.ts`
2. Add test in appropriate `describe` block:

```typescript
it('should do something on-chain', async () => {
    // Arrange
    const testData = { ... };
    
    // Act
    const result = await service.someMethod(testData);
    
    // Assert
    expect(result.success).toBe(true);
    expect(result.transactionHash).toBeDefined();
    
    // Verify on-chain state
    const state = await service.getState();
    expect(state).toBe(expectedState);
}, 30000); // 30s timeout
```

3. Run your test:
```bash
bun test -t "should do something"
```

### Best Practices

1. **Always clean up**: Reset Anvil between test runs for consistency
2. **Use unique IDs**: Generate unique agent IDs per test run
3. **Verify on-chain**: Always check actual blockchain state, not just return values
4. **Set timeouts**: Blockchain operations can be slow
5. **Log transactions**: Use `console.log` for transaction hashes to debug

## 🚦 CI/CD Integration

Example GitHub Actions workflow:

```yaml
name: On-Chain Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    
    steps:
      - uses: actions/checkout@v3
      
      - uses: oven-sh/setup-bun@v1
      
      - name: Install Foundry
        uses: foundry-rs/foundry-toolchain@v1
      
      - name: Install dependencies
        run: bun install
      
      - name: Start Anvil
        run: anvil --port 8545 &
      
      - name: Wait for Anvil
        run: sleep 2
      
      - name: Deploy test contract
        run: bun run deploy:test
        working-directory: packages/plugin-8004
      
      - name: Run on-chain tests
        run: bun test
        working-directory: packages/plugin-8004
```

## 📈 Performance Tips

1. **Use Anvil for development**: 1000x faster than public testnets
2. **Enable caching**: Service caches reduce duplicate calls
3. **Batch operations**: Group multiple transactions when possible
4. **Use snapshots**: Fork from a testnet state with `anvil --fork-url`

## 🎓 Learning Resources

- [Foundry Book](https://book.getfoundry.sh/)
- [Anvil Guide](https://book.getfoundry.sh/anvil/)
- [Vitest Documentation](https://vitest.dev/)
- [Ethers.js v6](https://docs.ethers.org/v6/)

## ✅ Success Checklist

- [ ] Foundry installed (`forge --version`)
- [ ] Anvil running (`curl http://localhost:8545`)
- [ ] Contract deployed (`cat __tests__/.env.test`)
- [ ] Tests passing (`bun test`)
- [ ] All 26+ tests green ✅

## 🎉 You're Ready!

Your on-chain integration tests are now running against a real blockchain. You can now:

- Develop with confidence knowing your code works on-chain
- Test against real contract interactions
- Verify transactions and state changes
- Debug issues with actual blockchain data

Happy testing! 🚀

