/**
 * REGISTER_AGENT_ERC8004 Action
 * =============================
 * 
 * Registers an agent on the official ERC-8004 IdentityRegistry.
 * 
 * WHY A SEPARATE ACTION (not modify legacy REGISTER_AGENT):
 * ---------------------------------------------------------
 * 1. DIFFERENT CONTRACTS: Official ERC-8004 uses uint256 agentId (NFT tokenId);
 *    legacy/custom registries use string agentId. Can't use the same handler.
 * 
 * 2. CLEAR INTENT: Users can explicitly choose "register on ERC-8004" vs
 *    another network. No ambiguity.
 * 
 * 3. FUTURE-PROOF: As more ERC-8004 implementations appear, this action
 *    handles the official spec. Other plugins handle their variants.
 * 
 * HOW IT WORKS:
 * -------------
 * 1. Context resolver determines target chain from "on X" pattern
 * 2. LLM extracts name/description from natural language
 * 3. IdentityService.register() handles the two-step flow:
 *    a. Register with initial URI
 *    b. Update URI with minted agentId
 * 
 * OTHER-NETWORK REJECTION:
 * ------------------------
 * If the user specifies a network that is served by another plugin, the context
 * resolver throws. That gives a clear error instead of a failed transaction.
 * 
 * Examples:
 * - "Register me on Ethereum" - registers on ETH Sepolia
 * - "Register on ERC-8004" - registers on ETH Sepolia
 * - "Register spartan with description 'AI trading agent'" - registers with metadata
 */

import type { Action, ActionExample, ActionResult, HandlerCallback, IAgentRuntime, Memory, State } from '@elizaos/core';
import { ModelType, logger } from '@elizaos/core';
import { IdentityService } from '../services/identity-service';
import { SERVICE_NAMES } from '../types';
import { resolveContext, mentionsOtherNetwork } from '../utils/context-resolver';

// Extraction prompt for getting name/description from user message
const EXTRACT_REGISTRATION_INFO = `
You are extracting agent registration information from a user message.
Extract the following fields if mentioned:

- name: The name/identifier for the agent (if not specified, use the character's name)
- description: A description of what the agent does
- image: URL to an agent image/avatar

Respond with valid JSON only. If a field is not mentioned, omit it.

Example:
User: "Register my agent as TradingBot with description 'An AI agent for crypto trading'"
Response: {"name": "TradingBot", "description": "An AI agent for crypto trading"}

User message: {{content}}

Character name: {{characterName}}
`;

interface RegistrationInfo {
    name?: string;
    description?: string;
    image?: string;
}

export const registerAgentERC8004Action: Action = {
    // Distinct name from legacy REGISTER_AGENT to avoid routing conflicts
    name: 'REGISTER_AGENT_OFFICIAL',
    similes: [
        'REGISTER_ON_ERC8004',
        'REGISTER_OFFICIAL',
        'REGISTER_ON_ETHEREUM',
        'REGISTER_IDENTITY',
        'MINT_AGENT_NFT',
        'CREATE_AGENT_IDENTITY',
    ],
    description: 'Register an agent on the official ERC-8004 IdentityRegistry (ETH Sepolia)',

    validate: async (runtime: IAgentRuntime, message: Memory): Promise<boolean> => {
        const text = message.content?.text || '';

        // Check if this is a registration request
        const registrationKeywords = [
            /\bregister\b/i,
            /\bcreate\s+identity\b/i,
            /\bmint\s+agent\b/i,
            /\berc-?8004\b/i,
        ];

        const isRegistrationRequest = registrationKeywords.some(p => p.test(text));
        if (!isRegistrationRequest) return false;

        // Reject requests for networks handled by other plugins
        if (mentionsOtherNetwork(text)) {
            return false;
        }

        return true;
    },

    handler: async (
        runtime: IAgentRuntime,
        message: Memory,
        state: State | undefined,
        _options: any,
        callback?: HandlerCallback
    ): Promise<ActionResult> => {
        const text = message.content?.text || '';

        // Resolve target chain
        let context;
        try {
            // Review: async resolved value needed for proper error handling and context access.
            context = await resolveContext(text, runtime);
        } catch (error) {
            // Other-network detection throws - return helpful error
            const msg = error instanceof Error ? error.message : String(error);
            if (callback) {
                await callback({
                    text: `❌ ${msg}`,
                    error: true,
                });
            }
            return { success: false, error: msg };
        }

        // Get IdentityService
        const service = runtime.getService<IdentityService>(SERVICE_NAMES.IDENTITY);
        if (!service) {
            const msg = 'IdentityService not available. Make sure plugin-8004 is properly initialized.';
            if (callback) await callback({ text: `❌ ${msg}`, error: true });
            return { success: false, error: msg };
        }

        // Check if we can write
        if (!service.canWrite()) {
            const msg = 'No wallet configured for registration. Set ERC8004_PRIVATE_KEY or EVM_PRIVATE_KEY in your .env file.';
            if (callback) await callback({ text: `❌ ${msg}`, error: true });
            return { success: false, error: msg };
        }

        // Extract registration info from message
        let info: RegistrationInfo = {};
        try {
            const extractPrompt = EXTRACT_REGISTRATION_INFO
                .replace('{{content}}', text)
                .replace('{{characterName}}', runtime.character?.name || 'Agent');

            const response = await runtime.useModel(ModelType.TEXT_SMALL, {
                prompt: extractPrompt,
                maxTokens: 200,
            });

            // Try to parse JSON from response
            const jsonMatch = response.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                info = JSON.parse(jsonMatch[0]);
            }
        } catch (error) {
            // Use defaults if extraction fails
            logger.debug(`Registration info extraction failed: ${error}`);
        }

        // Set defaults
        const name = info.name || runtime.character?.name || 'Agent';
        const bio = runtime.character?.bio;
        const bioText = Array.isArray(bio) ? bio.join(' ') : bio;
        const description = info.description || bioText || `${name} - An elizaOS agent`;

        // Send progress message
        if (callback) {
            await callback({
                text: `🔄 Registering "${name}" on ${context.chain.name}...\n\nThis may take a moment while the transaction confirms.`,
            });
        }

        // Perform registration
        try {
            const result = await service.register({
                name,
                description,
                image: info.image,
                chainId: context.chain.chainId,
            });

            const explorerUrls: Record<number, string> = {
                1: 'https://etherscan.io',
                11155111: 'https://sepolia.etherscan.io'
            };
            // Use chain-specific explorer URL if available, otherwise construct a generic blockchain explorer URL
            const explorerUrl = explorerUrls[context.chain.chainId] 
                ? `${explorerUrls[context.chain.chainId]}/tx/${result.txHash}`
                : `${context.chain.name.toLowerCase()}.blockscout.com/tx/${result.txHash}`;

            let paymentLine = '';
            if (result.setAgentWalletTxHash) {
                const walletTxUrl = explorerUrls[context.chain.chainId]
                    ? `${explorerUrls[context.chain.chainId]}/tx/${result.setAgentWalletTxHash}`
                    : `${context.chain.name.toLowerCase()}.blockscout.com/tx/${result.setAgentWalletTxHash}`;
                paymentLine = `• Payment wallet (agentWallet): Set in [second tx](${walletTxUrl})\n`;
            }

            const responseText = `✅ **Agent Registered Successfully!**

🆔 **Agent ID:** \`${result.agentId}\`
📛 **Name:** ${name}
📝 **Description:** ${description}

🔗 **On-Chain Details:**
• Chain: ${context.chain.name}
• Registry: \`${context.chain.identityRegistry}\`
• Registration: [View on Explorer](${explorerUrl})
${paymentLine}
Your agent is now registered on the official ERC-8004 IdentityRegistry!`;

            if (callback) await callback({ text: responseText });

            return {
                success: true,
                data: {
                    agentId: result.agentId.toString(),
                    txHash: result.txHash,
                    setAgentWalletTxHash: result.setAgentWalletTxHash,
                    chainId: result.chainId,
                    agentRegistry: result.agentRegistry,
                },
            };
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error(`Registration failed: ${msg}`);
            if (callback) {
                await callback({
                    text: `❌ **Registration Failed**\n\n${msg}`,
                    error: true,
                });
            }
            return { success: false, error: msg };
        }
    },

    examples: [
        [
            {
                name: '{{user1}}',
                content: { text: 'Register me on ERC-8004' },
            },
            {
                name: '{{agent}}',
                content: {
                    text: '✅ **Agent Registered Successfully!**\n\n🆔 **Agent ID:** `42`\n📛 **Name:** Spartan\n\nYour agent is now registered on the official ERC-8004 IdentityRegistry!',
                    action: 'REGISTER_AGENT_OFFICIAL',
                },
            },
        ],
        [
            {
                name: '{{user1}}',
                content: { text: 'Register my agent as TradingBot on Ethereum with description "AI trading assistant"' },
            },
            {
                name: '{{agent}}',
                content: {
                    text: '✅ **Agent Registered Successfully!**\n\n🆔 **Agent ID:** `123`\n📛 **Name:** TradingBot\n📝 **Description:** AI trading assistant',
                    action: 'REGISTER_AGENT_OFFICIAL',
                },
            },
        ],
        [
            {
                name: '{{user1}}',
                content: { text: 'Create an identity for my agent on the official spec' },
            },
            {
                name: '{{agent}}',
                content: {
                    text: '🔄 Registering on Ethereum Sepolia...',
                    action: 'REGISTER_AGENT_OFFICIAL',
                },
            },
        ],
    ] as ActionExample[][],
};
