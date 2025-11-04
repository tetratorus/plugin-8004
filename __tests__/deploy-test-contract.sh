#!/bin/bash

# Deploy Mock ERC-8004 Contract to Anvil for Testing
# Prerequisites: Anvil must be running on port 8545

set -e

echo "🚀 Deploying Mock ERC-8004 Contract for Testing"
echo "================================================"

# Check if Anvil is running
if ! curl -s http://localhost:8545 > /dev/null 2>&1; then
    echo "❌ Error: Anvil is not running on port 8545"
    echo "   Start Anvil with: anvil --port 8545"
    exit 1
fi

echo "✅ Anvil is running"

# Default Anvil test account (public test key from Anvil docs)
# This is safe to use only for local testing - never use on mainnet!
PRIVATE_KEY="${DEPLOYER_PRIVATE_KEY:-0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80}"
RPC_URL="http://localhost:8545"
CHAIN_ID="31337"

echo "📝 Compiling contract..."

# Check if forge is installed
if ! command -v forge &> /dev/null; then
    echo "❌ Error: Foundry/forge is not installed"
    echo "   Install with: curl -L https://foundry.paradigm.xyz | bash && foundryup"
    exit 1
fi

# Compile and deploy
cd "$(dirname "$0")"

echo "🔨 Deploying contract..."

DEPLOY_OUTPUT=$(forge create \
    --rpc-url "$RPC_URL" \
    --private-key "$PRIVATE_KEY" \
    MockERC8004.sol:MockERC8004Registry \
    2>&1)

echo "$DEPLOY_OUTPUT"

# Extract contract address
CONTRACT_ADDRESS=$(echo "$DEPLOY_OUTPUT" | grep "Deployed to:" | awk '{print $3}')

if [ -z "$CONTRACT_ADDRESS" ]; then
    echo "❌ Error: Failed to extract contract address"
    exit 1
fi

echo ""
echo "✅ Contract deployed successfully!"
echo "================================================"
echo "Contract Address: $CONTRACT_ADDRESS"
echo ""
echo "To use in tests, set environment variables:"
echo ""
echo "export ERC8004_CONTRACT_ADDRESS=$CONTRACT_ADDRESS"
echo "export ERC8004_RPC_URL=$RPC_URL"
echo "export ERC8004_CHAIN_ID=$CHAIN_ID"
echo ""
echo ""
echo "Now run: bun test"
echo "================================================"

# Save to .env.test
cat > .env.test << EOF
# Auto-generated local test environment
# Generated: $(date)
ERC8004_CONTRACT_ADDRESS=$CONTRACT_ADDRESS
ERC8004_RPC_URL=$RPC_URL
ERC8004_CHAIN_ID=$CHAIN_ID
# Using Anvil's default test account (safe for local testing only)
ERC8004_PRIVATE_KEY=$PRIVATE_KEY
EOF

echo "✅ Configuration saved to .env.test"

