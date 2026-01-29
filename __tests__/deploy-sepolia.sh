#!/bin/bash

# Deploy Mock ERC-8004 Contract to Base Sepolia for Testing
# Prerequisites: 
#   - DEPLOYER_PRIVATE_KEY must be set
#   - Wallet must have Base Sepolia ETH

set -e

echo "🚀 Deploying Mock ERC-8004 Contract to Base Sepolia"
echo "===================================================="

# Check if private key is set
if [ -z "$DEPLOYER_PRIVATE_KEY" ]; then
    echo "❌ Error: DEPLOYER_PRIVATE_KEY environment variable not set"
    echo "   Set with: export DEPLOYER_PRIVATE_KEY=0x..."
    echo ""
    echo "   ⚠️  Security Warning:"
    echo "   - Use a dedicated testnet wallet, not your mainnet wallet"
    echo "   - Never commit private keys to git"
    exit 1
fi

RPC_URL="https://sepolia.base.org"
CHAIN_ID="84532"

echo "📝 Checking wallet balance..."

# Check if forge is installed
if ! command -v forge &> /dev/null; then
    echo "❌ Error: Foundry/forge is not installed"
    echo "   Install with: curl -L https://foundry.paradigm.xyz | bash && foundryup"
    exit 1
fi

# Check if cast is installed (should be with Foundry)
if ! command -v cast &> /dev/null; then
    echo "❌ Error: Foundry/cast is not installed"
    echo "   Install with: curl -L https://foundry.paradigm.xyz | bash && foundryup"
    exit 1
fi

# Get wallet address from private key
WALLET_ADDRESS=$(cast wallet address --private-key "$DEPLOYER_PRIVATE_KEY" 2>/dev/null)
if [ -z "$WALLET_ADDRESS" ]; then
    echo "❌ Error: Invalid private key"
    exit 1
fi

echo "   Wallet: $WALLET_ADDRESS"

# Check balance
BALANCE=$(cast balance "$WALLET_ADDRESS" --rpc-url "$RPC_URL" 2>/dev/null)
if [ -z "$BALANCE" ] || [ "$BALANCE" = "0" ]; then
    echo "❌ Error: Wallet has no ETH on Base Sepolia"
    echo "   Get testnet ETH from: https://www.coinbase.com/faucets/base-ethereum-sepolia-faucet"
    exit 1
fi

echo "   Balance: $BALANCE wei"
echo "✅ Wallet funded"

# Compile and deploy
cd "$(dirname "$0")"

echo "🔨 Deploying contract..."

DEPLOY_OUTPUT=$(forge create \
    --rpc-url "$RPC_URL" \
    --private-key "$DEPLOYER_PRIVATE_KEY" \
    MockERC8004.sol:MockERC8004Registry \
    2>&1)

echo "$DEPLOY_OUTPUT"

# Extract contract address
CONTRACT_ADDRESS=$(echo "$DEPLOY_OUTPUT" | grep "Deployed to:" | awk '{print $3}')

if [ -z "$CONTRACT_ADDRESS" ]; then
    echo "❌ Error: Failed to extract contract address"
    echo "   Check the output above for errors"
    exit 1
fi

echo ""
echo "✅ Contract deployed successfully!"
echo "===================================================="
echo "Contract Address: $CONTRACT_ADDRESS"
echo "Chain: Base Sepolia (84532)"
echo "Explorer: https://sepolia.basescan.org/address/$CONTRACT_ADDRESS"
echo ""
echo "To use in tests, set environment variables:"
echo ""
echo "export ERC8004_CONTRACT_ADDRESS=$CONTRACT_ADDRESS"
echo "export ERC8004_RPC_URL=$RPC_URL"
echo "export ERC8004_CHAIN_ID=$CHAIN_ID"
echo "export ERC8004_PRIVATE_KEY=\$DEPLOYER_PRIVATE_KEY"
echo ""
echo "Now run: bun test"
echo "===================================================="

# Save to .env.sepolia
cat > .env.sepolia << EOF
# Auto-generated Base Sepolia test environment
# Generated: $(date)
# Contract: https://sepolia.basescan.org/address/$CONTRACT_ADDRESS
ERC8004_CONTRACT_ADDRESS=$CONTRACT_ADDRESS
ERC8004_RPC_URL=$RPC_URL
ERC8004_CHAIN_ID=$CHAIN_ID
# Note: Set ERC8004_PRIVATE_KEY separately for security
# export ERC8004_PRIVATE_KEY=\$DEPLOYER_PRIVATE_KEY
EOF

echo "✅ Configuration saved to .env.sepolia"
