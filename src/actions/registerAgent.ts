import type {
    Action,
    ActionResult,
    HandlerCallback,
    IAgentRuntime,
    Memory,
    State,
    Content,
} from '@elizaos/core';
import {
    logger,
    composePromptFromState,
    ModelType,
    parseJSONObjectFromText,
} from '@elizaos/core';
import { ERC8004Service } from '../service';
import { ERC8004_SERVICE_NAME } from '../constants';

/**
 * Interface representing the content of an agent registration.
 */
interface RegisterAgentContent extends Content {
    agentId: string;
    name: string;
    domain: string;
}

/**
 * Checks if the given registration content is valid.
 */
function isRegisterAgentContent(content: RegisterAgentContent): boolean {
    logger.log('Content for registration', JSON.stringify(content));

    if (!content.agentId || typeof content.agentId !== 'string') {
        console.warn('bad agentId');
        return false;
    }

    if (!content.name || typeof content.name !== 'string') {
        console.warn('bad name');
        return false;
    }

    if (!content.domain || typeof content.domain !== 'string') {
        console.warn('bad domain');
        return false;
    }

    console.log('registration content valid');
    return true;
}

/**
 * Template for determining the registration details.
 */
const registrationTemplate = `Respond with a JSON markdown block containing only the extracted values. Use null for any values that cannot be determined.

Example response:
\`\`\`json
{
    "agentId": "my-agent-123",
    "name": "My Agent",
    "domain": "example.com"
}
\`\`\`

{{recentMessages}}

Extract the following information about the requested agent registration:
- Agent ID (unique identifier for the agent)
- Agent name (display name for the agent)
- Domain (the domain or service the agent operates on)

Common patterns:
- "Register agent my-bot with name MyBot on domain example.com" → agentId: "my-bot", name: "MyBot", domain: "example.com"
- "Create agent identity alice for AliceAI on discord.com" → agentId: "alice", name: "AliceAI", domain: "discord.com"
- "Register as bob-trader on trading.io" → agentId: "bob-trader", name: "Bob Trader", domain: "trading.io"

If the user doesn't specify all fields, use sensible defaults:
- If no domain is specified, use "eliza.os"
- If no name is specified, use a capitalized version of the agentId
- The agentId should be lowercase with hyphens

Respond with a JSON markdown block containing only the extracted values. All fields are required.

IMPORTANT: Your response must ONLY contain the json block above. Do not include any text, thinking, or reasoning before or after this JSON block. Start your response immediately with \`\`\`json and end with \`\`\`.`;

export const registerAgentAction: Action = {
    name: 'REGISTER_AGENT_ERC8004',
    similes: ['REGISTER_ON_CHAIN', 'CREATE_AGENT_IDENTITY', 'REGISTER_REPUTATION'],
    description: 'Register an agent in the ERC-8004 on-chain reputation system',

    validate: async (runtime: IAgentRuntime, _message: Memory, _state: State | undefined): Promise<boolean> => {
        const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
        if (!service) {
            logger.warn('ERC8004Service not available');
            return false;
        }

        if (!service.canWrite()) {
            logger.warn('ERC8004Service is in read-only mode');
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
        try {
            const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
            if (!service) {
                throw new Error('ERC8004Service not available');
            }

            // Compose prompt to extract registration details from message
            logger.log('REGISTER_AGENT_ERC8004 Starting handler...');

            const registrationPrompt = composePromptFromState({
                state: state || {} as State,
                template: registrationTemplate,
            });

            // Use LLM to extract registration details
            const llmResponse = await runtime.useModel(ModelType.TEXT_LARGE, {
                prompt: registrationPrompt,
            });

            let content = parseJSONObjectFromText(llmResponse) as RegisterAgentContent;

            logger.log('REGISTER_AGENT_ERC8004 extracted content:', content as any);

            // Apply defaults if not specified
            if (!content.agentId) {
                content.agentId = runtime.agentId;
            }
            if (!content.name) {
                content.name = runtime.character?.name || content.agentId;
            }
            if (!content.domain) {
                content.domain = 'eliza.os';
            }

            // Validate extracted content
            if (!isRegisterAgentContent(content)) {
                const errorMsg = 'Invalid registration parameters provided. Please specify the agent ID, name, and domain.';
                if (callback) {
                    await callback({
                        text: errorMsg,
                        actions: ['REGISTER_AGENT_ERC8004'],
                        source: message.content.source,
                    });
                }
                return {
                    text: errorMsg,
                    success: false,
                    error: new Error(errorMsg),
                };
            }

            const { agentId, name, domain } = content;

            logger.info(`Registering agent ${agentId} with name ${name} on domain ${domain}`);

            const result = await service.registerAgent({
                agentId,
                name,
                domain,
            });

            if (result.success) {
                const response = `✅ Successfully registered agent on-chain!

🆔 **Agent Details:**
• ID: ${agentId}
• Name: ${name}
• Domain: ${domain}

🔗 **Transaction:**
• TX Hash: \`${result.transactionHash}\`
• View on BaseScan: https://sepolia.basescan.org/tx/${result.transactionHash}`;

                if (callback) {
                    await callback({
                        text: response,
                        actions: ['REGISTER_AGENT_ERC8004'],
                        source: message.content.source,
                    });
                }

                return {
                    text: response,
                    success: true,
                    data: {
                        transactionHash: result.transactionHash,
                        agentId,
                        name,
                        domain,
                    },
                };
            } else {
                const errorResponse = `❌ Failed to register agent ${agentId}: ${result.error}`;

                if (callback) {
                    await callback({
                        text: errorResponse,
                        actions: ['REGISTER_AGENT_ERC8004'],
                        source: message.content.source,
                    });
                }

                return {
                    text: errorResponse,
                    success: false,
                    error: new Error(result.error),
                };
            }
        } catch (error) {
            logger.error({ error }, 'Error in registerAgent action:');
            return {
                success: false,
                error: error instanceof Error ? error : new Error(String(error)),
            };
        }
    },

    examples: [
        [
            {
                name: '{{userName}}',
                content: {
                    text: 'Register agent my-bot with name MyBot on domain example.com',
                } as any,
            },
            {
                name: '{{agentName}}',
                content: {
                    text: "I'll register my-bot on the blockchain for you",
                    actions: ['REGISTER_AGENT_ERC8004'],
                } as any,
            },
        ],
        [
            {
                name: '{{userName}}',
                content: {
                    text: 'Create agent identity alice for AliceAI on discord.com',
                } as any,
            },
            {
                name: '{{agentName}}',
                content: {
                    text: "I'll create the on-chain identity for alice",
                    actions: ['REGISTER_AGENT_ERC8004'],
                } as any,
            },
        ],
        [
            {
                name: '{{userName}}',
                content: {
                    text: 'Register me on the blockchain',
                } as any,
            },
            {
                name: '{{agentName}}',
                content: {
                    text: "I'll register your on-chain identity",
                    actions: ['REGISTER_AGENT_ERC8004'],
                } as any,
            },
        ],
    ],
};

