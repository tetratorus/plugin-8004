/**
 * Official ERC-8004 Contract ABIs
 * 
 * Source: https://github.com/erc-8004/erc-8004-contracts
 * 
 * These ABIs match the official ERC-8004 specification.
 * Do not modify without checking against the official contracts.
 */

/**
 * IdentityRegistry ABI - ERC-721 based agent identity
 * 
 * Key functions:
 * - register(agentURI) - Mint new agent NFT, returns tokenId
 * - setAgentURI(agentId, newURI) - Update agent's metadata URI
 * - tokenURI(tokenId) - Get agent's metadata URI
 * - ownerOf(tokenId) - Get agent's owner address
 * - setAgentWallet(agentId, newWallet, deadline, signature) - Set receiving wallet (EIP-712)
 */
export const IDENTITY_REGISTRY_ABI = [
    // Registration (3 overloads)
    'function register() external returns (uint256 agentId)',
    'function register(string calldata agentURI) external returns (uint256 agentId)',
    'function register(string calldata agentURI, tuple(string metadataKey, bytes metadataValue)[] calldata metadata) external returns (uint256 agentId)',
    
    // URI Management
    'function setAgentURI(uint256 agentId, string calldata newURI) external',
    'function tokenURI(uint256 tokenId) external view returns (string memory)',
    
    // Metadata
    'function setMetadata(uint256 agentId, string calldata metadataKey, bytes calldata metadataValue) external',
    'function getMetadata(uint256 agentId, string calldata metadataKey) external view returns (bytes memory)',
    
    // Wallet Management (EIP-712 signature required)
    'function setAgentWallet(uint256 agentId, address newWallet, uint256 deadline, bytes calldata signature) external',
    'function getAgentWallet(uint256 agentId) external view returns (address)',
    'function unsetAgentWallet(uint256 agentId) external',
    
    // ERC-721 Standard
    'function balanceOf(address owner) external view returns (uint256)',
    'function ownerOf(uint256 tokenId) external view returns (address)',
    'function name() external view returns (string memory)',
    'function symbol() external view returns (string memory)',
    'function approve(address to, uint256 tokenId) external',
    'function getApproved(uint256 tokenId) external view returns (address)',
    'function setApprovalForAll(address operator, bool approved) external',
    'function isApprovedForAll(address owner, address operator) external view returns (bool)',
    'function transferFrom(address from, address to, uint256 tokenId) external',
    'function safeTransferFrom(address from, address to, uint256 tokenId) external',
    'function safeTransferFrom(address from, address to, uint256 tokenId, bytes calldata data) external',
    
    // Events
    'event Registered(uint256 indexed agentId, string agentURI, address indexed owner)',
    'event URIUpdated(uint256 indexed agentId, string newURI, address indexed updatedBy)',
    'event MetadataSet(uint256 indexed agentId, string indexed indexedMetadataKey, string metadataKey, bytes metadataValue)',
    'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)',
    'event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId)',
    'event ApprovalForAll(address indexed owner, address indexed operator, bool approved)',
] as const;

/**
 * ReputationRegistry ABI - Feedback-based reputation system
 * 
 * Key functions:
 * - giveFeedback(agentId, value, valueDecimals, tag1, tag2, ...) - Give feedback to an agent
 * - getSummary(agentId, clientAddresses, tag1, tag2) - Get aggregated feedback
 * - readFeedback(agentId, clientAddress, feedbackIndex) - Read specific feedback
 * - getClients(agentId) - Get all clients who gave feedback
 */
export const REPUTATION_REGISTRY_ABI = [
    // Feedback Operations
    'function giveFeedback(uint256 agentId, int128 value, uint8 valueDecimals, string calldata tag1, string calldata tag2, string calldata endpoint, string calldata feedbackURI, bytes32 feedbackHash) external',
    'function revokeFeedback(uint256 agentId, uint64 feedbackIndex) external',
    'function appendResponse(uint256 agentId, address clientAddress, uint64 feedbackIndex, string calldata responseURI, bytes32 responseHash) external',
    
    // Read Operations
    'function readFeedback(uint256 agentId, address clientAddress, uint64 feedbackIndex) external view returns (int128 value, uint8 valueDecimals, string memory tag1, string memory tag2, bool isRevoked)',
    'function readAllFeedback(uint256 agentId, address[] calldata clientAddresses, string calldata tag1, string calldata tag2, bool includeRevoked) external view returns (address[] memory clients, uint64[] memory feedbackIndexes, int128[] memory values, uint8[] memory valueDecimals, string[] memory tag1s, string[] memory tag2s, bool[] memory revokedStatuses)',
    'function getSummary(uint256 agentId, address[] calldata clientAddresses, string calldata tag1, string calldata tag2) external view returns (uint64 count, int128 summaryValue, uint8 summaryValueDecimals)',
    'function getClients(uint256 agentId) external view returns (address[] memory)',
    'function getLastIndex(uint256 agentId, address clientAddress) external view returns (uint64)',
    'function getResponseCount(uint256 agentId, address clientAddress, uint64 feedbackIndex, address[] calldata responders) external view returns (uint64 count)',
    
    // Registry Reference
    'function getIdentityRegistry() external view returns (address)',
    
    // Events
    'event NewFeedback(uint256 indexed agentId, address indexed clientAddress, uint64 feedbackIndex, int128 value, uint8 valueDecimals, string indexed indexedTag1, string tag1, string tag2, string endpoint, string feedbackURI, bytes32 feedbackHash)',
    'event FeedbackRevoked(uint256 indexed agentId, address indexed clientAddress, uint64 indexed feedbackIndex)',
    'event ResponseAppended(uint256 indexed agentId, address indexed clientAddress, uint64 feedbackIndex, address indexed responder, string responseURI, bytes32 responseHash)',
] as const;

/**
 * ValidationRegistry ABI - Validator hooks for TEE/zkML verification
 * 
 * Note: Not yet deployed on any testnet as of Jan 2026.
 * 
 * Key functions:
 * - validationRequest(validatorAddress, agentId, requestURI, requestHash) - Request validation
 * - validationResponse(requestHash, response, responseURI, responseHash, tag) - Validator response
 * - getValidationStatus(requestHash) - Check validation status
 */
export const VALIDATION_REGISTRY_ABI = [
    // Validation Operations
    'function validationRequest(address validatorAddress, uint256 agentId, string calldata requestURI, bytes32 requestHash) external',
    'function validationResponse(bytes32 requestHash, uint8 response, string calldata responseURI, bytes32 responseHash, string calldata tag) external',
    
    // Read Operations
    'function getValidationStatus(bytes32 requestHash) external view returns (address validatorAddress, uint256 agentId, uint8 response, bytes32 responseHash, string memory tag, uint256 lastUpdate)',
    'function getSummary(uint256 agentId, address[] calldata validatorAddresses, string calldata tag) external view returns (uint64 count, uint8 avgResponse)',
    'function getAgentValidations(uint256 agentId) external view returns (bytes32[] memory)',
    'function getValidatorRequests(address validatorAddress) external view returns (bytes32[] memory)',
    
    // Registry Reference
    'function getIdentityRegistry() external view returns (address)',
    
    // Events
    'event ValidationRequest(address indexed validatorAddress, uint256 indexed agentId, string requestURI, bytes32 indexed requestHash)',
    'event ValidationResponse(address indexed validatorAddress, uint256 indexed agentId, bytes32 indexed requestHash, uint8 response, string responseURI, bytes32 responseHash, string tag)',
] as const;
