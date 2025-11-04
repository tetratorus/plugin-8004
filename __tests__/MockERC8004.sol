// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title MockERC8004Registry
 * @notice Minimal mock implementation of ERC-8004 for testing
 * @dev This is a simplified version for testing purposes only
 */
contract MockERC8004Registry {
    struct Agent {
        address owner;
        string name;
        string domain;
        bool active;
        uint256 reputation;
        uint256 lastUpdate;
    }

    mapping(string => Agent) public agents;
    mapping(string => bool) public registered;

    event AgentRegistered(string indexed agentId, address indexed owner, string name, string domain);
    event AgentUpdated(string indexed agentId, string name, string domain);
    event AgentDeactivated(string indexed agentId);
    event AgentEndorsed(string indexed agentId, address indexed endorser, uint256 amount);
    event AgentPenalized(string indexed agentId, address indexed penalizer, uint256 amount);
    event AgentReported(string indexed agentId, address indexed reporter, string reason);

    /**
     * @notice Register a new agent
     */
    function registerAgent(
        string memory agentId,
        string memory name,
        string memory domain
    ) external {
        require(!registered[agentId], "Agent already registered");
        require(bytes(agentId).length > 0, "Agent ID cannot be empty");
        require(bytes(name).length > 0, "Name cannot be empty");

        agents[agentId] = Agent({
            owner: msg.sender,
            name: name,
            domain: domain,
            active: true,
            reputation: 0,
            lastUpdate: block.timestamp
        });
        registered[agentId] = true;

        emit AgentRegistered(agentId, msg.sender, name, domain);
    }

    /**
     * @notice Update agent information
     */
    function updateAgent(
        string memory agentId,
        string memory name,
        string memory domain
    ) external {
        require(registered[agentId], "Agent not registered");
        require(agents[agentId].owner == msg.sender, "Not agent owner");
        require(bytes(name).length > 0, "Name cannot be empty");

        agents[agentId].name = name;
        agents[agentId].domain = domain;
        agents[agentId].lastUpdate = block.timestamp;

        emit AgentUpdated(agentId, name, domain);
    }

    /**
     * @notice Deactivate an agent
     */
    function deactivateAgent(string memory agentId) external {
        require(registered[agentId], "Agent not registered");
        require(agents[agentId].owner == msg.sender, "Not agent owner");
        require(agents[agentId].active, "Agent already deactivated");

        agents[agentId].active = false;
        agents[agentId].lastUpdate = block.timestamp;

        emit AgentDeactivated(agentId);
    }

    /**
     * @notice Get agent information
     */
    function getAgent(string memory agentId) 
        external 
        view 
        returns (
            address owner,
            string memory name,
            string memory domain,
            bool active,
            uint256 reputation,
            uint256 lastUpdate
        ) 
    {
        require(registered[agentId], "Agent not registered");
        Agent memory agent = agents[agentId];
        return (
            agent.owner,
            agent.name,
            agent.domain,
            agent.active,
            agent.reputation,
            agent.lastUpdate
        );
    }

    /**
     * @notice Check if agent is active
     */
    function isAgentActive(string memory agentId) external view returns (bool) {
        if (!registered[agentId]) return false;
        return agents[agentId].active;
    }

    /**
     * @notice Get agent reputation score
     */
    function getAgentReputation(string memory agentId) external view returns (uint256) {
        require(registered[agentId], "Agent not registered");
        return agents[agentId].reputation;
    }

    /**
     * @notice Endorse an agent (increase reputation)
     */
    function endorseAgent(string memory agentId, uint256 amount) external {
        require(registered[agentId], "Agent not registered");
        require(amount > 0, "Amount must be positive");
        require(agents[agentId].active, "Agent not active");

        agents[agentId].reputation += amount;
        agents[agentId].lastUpdate = block.timestamp;

        emit AgentEndorsed(agentId, msg.sender, amount);
    }

    /**
     * @notice Penalize an agent (decrease reputation)
     */
    function penalizeAgent(string memory agentId, uint256 amount) external {
        require(registered[agentId], "Agent not registered");
        require(amount > 0, "Amount must be positive");
        require(agents[agentId].active, "Agent not active");

        // Prevent underflow - reputation cannot go below 0
        if (agents[agentId].reputation >= amount) {
            agents[agentId].reputation -= amount;
        } else {
            agents[agentId].reputation = 0;
        }
        
        agents[agentId].lastUpdate = block.timestamp;

        emit AgentPenalized(agentId, msg.sender, amount);
    }

    /**
     * @notice Report an agent for malicious behavior
     */
    function reportAgent(string memory agentId, string memory reason) external {
        require(registered[agentId], "Agent not registered");
        require(bytes(reason).length > 0, "Reason cannot be empty");

        // In a real implementation, this might decrease reputation or trigger governance
        agents[agentId].lastUpdate = block.timestamp;

        emit AgentReported(agentId, msg.sender, reason);
    }
}

