export interface ERC8004Config {
    rpcUrl?: string;
    chainId?: number;
    contractAddress: string;
    privateKey?: string;
}

export interface AgentInfo {
    owner: string;
    name: string;
    domain: string;
    active: boolean;
    reputation: bigint;
    lastUpdate: bigint;
}

export interface AgentRegistration {
    agentId: string;
    name: string;
    domain: string;
}

export interface AgentEndorsement {
    agentId: string;
    amount: bigint;
}

export interface AgentReport {
    agentId: string;
    reason: string;
}

export interface TransactionResult {
    success: boolean;
    transactionHash?: string;
    error?: string;
}

export interface ReputationScore {
    agentId: string;
    score: bigint;
    timestamp: number;
}

export type ChainId = 31337 | 1 | 8453 | 11155111 | 84532;

