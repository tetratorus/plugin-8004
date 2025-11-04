import { z } from 'zod';
import type { IAgentRuntime } from '@elizaos/core';
import { SUPPORTED_CHAINS } from './constants';
import { ChainId } from './types';

const ERC8004SettingsSchema = z.object({
    ERC8004_RPC_URL: z.string().url().optional(),
    ERC8004_CHAIN_ID: z
        .string()
        .transform((val) => parseInt(val, 10))
        .refine(
            (val) => Object.values(SUPPORTED_CHAINS).includes(val as ChainId),
            'Chain ID must be a supported chain'
        )
        .optional(),
    ERC8004_CONTRACT_ADDRESS: z
        .string()
        .regex(/^0x[a-fA-F0-9]{40}$/, 'Invalid Ethereum address format'),
    ERC8004_PRIVATE_KEY: z
        .string()
        .regex(/^0x[a-fA-F0-9]{64}$/, 'Invalid private key format')
        .optional(),
});

export type ERC8004Settings = z.infer<typeof ERC8004SettingsSchema>;

export async function validateERC8004Config(
    runtime: IAgentRuntime
): Promise<ERC8004Settings> {
    try {
        const settings = {
            ERC8004_RPC_URL: runtime.getSetting('ERC8004_RPC_URL'),
            ERC8004_CHAIN_ID: runtime.getSetting('ERC8004_CHAIN_ID'),
            ERC8004_CONTRACT_ADDRESS: runtime.getSetting('ERC8004_CONTRACT_ADDRESS'),
            ERC8004_PRIVATE_KEY: runtime.getSetting('ERC8004_PRIVATE_KEY'),
        };

        return await ERC8004SettingsSchema.parseAsync(settings);
    } catch (error) {
        if (error instanceof z.ZodError) {
            const errorMessages = error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join(', ');
            throw new Error(`ERC-8004 configuration validation failed: ${errorMessages}`);
        }
        throw error;
    }
}

